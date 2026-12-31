# Architecture

- `src/index.js` — single dependency-free analysis module shared by runtime environments; TypeScript declarations in `src/index.d.ts`.
- `bin/preflight.js` — Node CLI, bounded JSON loading and output modes.
- `web/` — local browser interface, using textContent for all report messages. Browser CSP denies external connections.
- `scripts/build.mjs` — copies the browser assets and actual analysis module to `dist`; no bundler.
- `test/` — Node built-in test runner covering data shapes, comparison behavior, security/redaction and CLI exit codes.
- `examples/` — original synthetic workflows and destination inventory.

The engine indexes workflow IDs, credentials, and literal webhook routes, then walks workflow nodes and connections. Destination metadata lives only in memory. Nothing imports or runs application code from the workflow.

Decision: use standard ECMAScript modules and the Node standard library with explicit public TypeScript declarations to avoid a runtime dependency tree and make the same module usable in browsers. No hosted database or AI API is needed. The initial scope is migration-specific, avoiding duplication of broad existing lint tools.
