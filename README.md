# n8n Export Preflight

A dependency-free, offline migration checker for exported n8n workflows. Compare a workflow bundle with a destination inventory before importing it. This is an independent tool and is not affiliated with n8n.

[Try a migration check with two sample destinations](https://github.com/krunal882/n8n-export-preflight/blob/main/docs/MIGRATION.md) · [Share migration feedback](https://github.com/krunal882/n8n-export-preflight/issues/new?template=migration-feedback.yml)

## Live demo and source

- [Browser checker](https://n8n-export-preflight-krunal.workspace-472288.chatgpt.site)
- [Download the CLI tarball](https://n8n-export-preflight-krunal.workspace-472288.chatgpt.site/n8n-export-preflight-0.1.0.tgz)

The tool and its MIT-licensed source are public. The npm distribution is [`@krunal-vekariya/n8n-export-preflight`](https://www.npmjs.com/package/@krunal-vekariya/n8n-export-preflight). Install the published package with Node.js 22 or later.

```sh
npm install -g @krunal-vekariya/n8n-export-preflight@0.1.1
n8n-export-preflight --help
```

If the npm package-name lookup is temporarily unavailable, install the verified public npm registry tarball directly:

```sh
npm install -g https://registry.npmjs.org/@krunal-vekariya/n8n-export-preflight/-/n8n-export-preflight-0.1.1.tgz
```

The original v0.1.0 CLI tarball is also available from the demo. The published npm v0.1.1 CLI prints v0.1.0 for both `--help` and `--version`. Check the installed version with `npm ls -g @krunal-vekariya/n8n-export-preflight --depth=0` for a global install. The source on main reads the version from the package manifest.

## Quick start

Requires Node.js 22+.

Run from source:

```sh
npm ci --ignore-scripts
npm test
npm run typecheck
node bin/preflight.js examples/bundle.json --target examples/target.json
```

The synthetic example intentionally produces errors and warnings. Add `--fail-on none` to inspect them without a nonzero findings exit status.

Build the browser version:

```sh
npm run build
python -m http.server 8000 --directory dist
```

Visit http://localhost:8000, load the example, and analyze. No backend or external service is required. The source does not make network requests. If publishing a static demo, serve only `dist/`.

### What it checks

| Check | Behavior |
|---|---|
| Workflow IDs and references | Duplicate IDs, literal Execute Sub-workflow target and error handler references, in-bundle ID remapping reminders |
| Node compatibility | Exact node type and typeVersion presence using a destination inventory |
| Credential references | Same-type ID match, ambiguous ID/name, same-name rebind suggestion, absent reference |
| Webhook routes | Potential literal method/path overlaps inside bundle and against a target inventory; disabled nodes excluded and dynamic/parameterized routes flagged for manual review |
| Variables and environment | Statically recognizable literal names in expression parameters, with no evaluation |
| Structure | Invalid nodes, repeated names/IDs and missing connection sources/targets |

### Destination inventory

Prepare the inventory yourself with metadata from your authorized destination. Do not export credential data or environment values. The inventory format is this project's schema, not an official n8n API response.

```json
{
  "credentials": [{"type":"httpHeaderAuth","id":"destination-id","name":"Example header"}],
  "workflowIds": ["workflow-id"],
  "nodeTypes": {"n8n-nodes-base.httpRequest":[4.1,4.2]},
  "variables": ["BASE_URL"],
  "envNames": ["SERVICE_KEY"],
  "webhooks": [{"method":"POST","path":"demo-intake","workflowId":"other-workflow"}]
}
```

Each field is optional. Omitted fields mean **unchecked**. An explicit empty array or map means you believe the corresponding inventory is empty, so absent references are reported. The target inventory is not fetched automatically; its accuracy and currency matter.

### CLI

```sh
node bin/preflight.js ./workflows --target target.json --format json --fail-on warning
```

Multiple files and directories are supported. Directories are traversed in lexical order; symlinks are skipped. JSON arrays are flattened in input order and workflow/node indices in diagnostic locations are zero-based. If the target inventory is inside a scanned directory, it is excluded from workflow inputs. Reports use fixed messages, codes, and numeric positions without raw workflow names, node names, credential IDs, environment values or webhook paths.

| Exit | Meaning |
|---|---|
| 0 | No findings at selected threshold |
| 1 | Findings at selected threshold |
| 2 | Invalid input or usage |

`--fail-on error` (default), `warning`, or `none`. A clean result only covers supported static checks and any supplied inventory sections.

### Programmatic API

```js
import { analyze, exitCode } from './src/index.js';
const report = analyze(workflows, { target: inventory });
console.log(report.summary, report.status);
process.exitCode = exitCode(report);
```

See [API reference](docs/API.md), [architecture](docs/ARCHITECTURE.md), [contribution guidance](CONTRIBUTING.md), and [roadmap](ROADMAP.md).

### CI

Use the same checked-in command in any CI pipeline. See the included GitHub Actions workflow for the package's build/test and synthetic fixture smoke test. For a deployment pipeline, commit only sanitized workflow exports and nonsecret target metadata and invoke the CLI with your desired threshold.

## Limitations and privacy

This is a focused static migration preflight. It does not execute workflows or expressions, check live credentials or permissions, infer dynamic references, fully model n8n routing or all node families, validate destination inventory freshness, or guarantee production readiness. Expression checks use a conservative literal pattern and may miss or over-report unusual expressions. Node version matching is exact; legitimate target upgrade behavior requires manual review. Imported IDs can change. Check all workflow status (active vs inactive), authentication, environment settings and runtime behavior after import. No telemetry or network calls are implemented. Inputs remain in process/browser memory, but source files or terminal logs on your own system may contain sensitive metadata. Keep real exports local and share only sanitized diagnostic reports. CLI/browser input limit: 10 MiB combined. Larger bundles should be split; collision coverage is then per analysis.

## License

MIT. Project is independent of n8n. Synthetic examples are original fixtures.
