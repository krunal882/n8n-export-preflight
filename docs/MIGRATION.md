# Check an n8n migration before importing

Try the two examples below with Node.js 22 or later from the [repository root](https://github.com/krunal882/n8n-export-preflight). They run offline on synthetic files. No n8n account, import, or credentials are required.

## Compare two destinations

```sh
node bin/preflight.js examples/bundle.json --target examples/target.json
```

The first command intentionally exits with code 1. It flags three errors and two warnings. Run this second command separately.

```sh
node bin/preflight.js examples/bundle.json --target examples/target-aligned.json --fail-on warning
```

The same two workflows now produce zero errors, zero warnings and one informational reminder. The command exits with code 0. The synthetic destinations differ in five ways.

| First finding | What changed in the second destination | What to verify on a real migration |
|---|---|---|
| TARGET_WEBHOOK_COLLISION | The existing route has a different path | Check which published workflow owns the method and path before changing any route. |
| NODE_VERSION_MISSING | HTTP Request 4.2 is listed | Confirm that this exact node version is available on the destination. |
| CREDENTIAL_REBIND | Credential type and ID match | Have an authorized owner verify the binding and access. A matching name alone is insufficient. |
| VARIABLE_MISSING | The referenced variable name exists | Confirm the variable is available to the correct project. Keep its value private. |
| WORKFLOW_REF_MISSING | The destination has the error handler | Check the destination ID and access before importing the caller. |

Both runs retain WORKFLOW_REF_IN_BUNDLE. After a test import, check that the caller points to the new sub-workflow ID. An inventory comparison cannot establish successful execution. Never edit an inventory just to make the check pass.

## Collect a minimal destination inventory

This manual procedure follows the n8n 3.x editor documentation. UI labels, available node versions, and permissions vary by release. Record the exact destination version and collection date separately. Keep both files outside your Git working tree and cloud-synced folders.

1. Use an authorized test project on the destination, or an isolated instance with the same n8n build and node packages. Create a blank scratch workflow. Do not open or export a production workflow for this step.
2. Add only the node types needed for the comparison. Leave all credentials, headers, expressions and data unset. Keep it unpublished and do not execute it.
3. In the workflow menu choose **Export JSON**. Inspect the scratch JSON locally. Copy only the exact `type` and numeric `typeVersion` of each node into a new `nodeTypes` map. A newly added node reveals one version, not every supported version. Check any missing version against the installed release before making changes. Discard the scratch export when finished.
4. If authorized, get the referenced workflow IDs from the destination workflow settings title or URL. Record just the IDs under `workflowIds`. An isolated instance is useful for node versions, but its workflow IDs and routes cannot stand in for the real destination.
5. Ask the destination owner to confirm any remaining sections locally. Use credential type and reference ID only, variable or environment **names** only, and literal webhook methods and paths only. Omit sections that cannot be checked reliably. Never export credential payloads or copy API tokens, secret values, full URLs or real customer data.

Here is a partial synthetic inventory for a target where Webhook 2.3 was observed. Replace the sample data with verified local metadata.

```json
{
  "nodeTypes": { "n8n-nodes-base.webhook": [2.3] },
  "workflowIds": ["example-handler"]
}
```

Every section is optional. An omitted section is unchecked. An explicit empty list or map asserts that nothing is available in that section. An incomplete list can produce false alarms. Review TARGET_COVERAGE_INCOMPLETE and all unverified references even if the process exits successfully.

## Run a local check

Use the [published CLI](https://www.npmjs.com/package/@krunal-vekariya/n8n-export-preflight) with an authorized export and the inventory kept on your computer.

```sh
n8n-export-preflight ./workflow.json --target ./target.json --fail-on warning
```

Exit 1 means findings reached the threshold. Exit 2 means the input or command needs attention. Use an isolated test environment for follow-up verification. Never post exports, credentials, raw reports or screenshots. If a finding helped or was incorrect, [share a sanitized observation](https://github.com/krunal882/n8n-export-preflight/issues/new?template=migration-feedback.yml). Indicate whether you tried a real migration, a rehearsal or an example.

### n8n references

- [Export menu and sensitive fields in workflow files](https://docs.n8n.io/workflows/export-import/)
- [Where to find a workflow ID](https://docs.n8n.io/workflows/workflow-id/)
- [Webhook node versions and production registration](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/)
