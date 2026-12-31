"""Local Chromium smoke test. Run after npm run build with playwright installed."""
import os
import http.server
import pathlib
import threading
from playwright.sync_api import sync_playwright

folder = pathlib.Path(__file__).resolve().parents[1] / "dist"
class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(folder),**kwargs)
    def log_message(self,*args): pass

server = http.server.ThreadingHTTPServer(("127.0.0.1",0),Handler)
thread = threading.Thread(target=server.serve_forever,daemon=True)
thread.start()
origin = f"http://127.0.0.1:{server.server_port}"
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_BIN") or None,args=["--no-sandbox","--disable-dev-shm-usage"])
        page=browser.new_page(viewport={"width":1280,"height":900},accept_downloads=True)
        external=[]
        failures=[]
        page.on("request",lambda req: external.append(req.url) if not req.url.startswith(origin) and not req.url.startswith("blob:") else None)
        page.on("pageerror",lambda exc:failures.append(str(exc)))
        page.goto(origin)
        page.get_by_role("button",name="Load example").click()
        page.get_by_role("button",name="Analyze bundle").click()
        assert "1 workflow(s)" in page.locator("#status").inner_text()
        assert page.get_by_text("TARGET_WEBHOOK_COLLISION").is_visible()
        page.select_option("#severity","warning")
        assert page.get_by_text("CREDENTIAL_REBIND").is_visible()
        assert not page.get_by_text("TARGET_WEBHOOK_COLLISION").is_visible()
        with page.expect_download() as info:
            page.get_by_role("button",name="Download JSON").click()
        assert info.value.suggested_filename=="migration-preflight-report.json"
        page.get_by_role("button",name="Clear").click()
        assert page.locator("#download").is_disabled()
        page.locator("#workflow").fill("not JSON SECRET")
        page.get_by_role("button",name="Analyze bundle").click()
        assert "Invalid JSON" in page.locator("#error").inner_text()
        assert "SECRET" not in page.locator("#error").inner_text()
        page.locator("#workflow-file").set_input_files(str(folder.parent/"examples"/"bundle.json"))
        page.locator("#target-file").set_input_files(str(folder.parent/"examples"/"target.json"))
        page.wait_for_function("document.getElementById('workflow').value.includes('customer-notice') && document.getElementById('target').value.includes('new-credential')")
        page.get_by_role("button",name="Analyze bundle").click()
        assert "2 workflow(s)" in page.locator("#status").inner_text()
        page.select_option("#severity","all")
        assert page.get_by_text("WORKFLOW_REF_MISSING").is_visible()
        assert not external, external
        assert not failures, failures
        page.set_viewport_size({"width":390,"height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        browser.close()
    print("Browser smoke test passed: example, filter, JSON download, clear, invalid input, file upload, mobile layout; no external request or page errors.")
finally:
    server.shutdown()
    server.server_close()
