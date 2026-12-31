# Programmatic API

`analyze(input, {target})` accepts parsed JSON corresponding to one export object or an array of exports. A workflow must include a `nodes` array. It returns reportVersion 1, counts, diagnostic severity summary, reference statuses, distinct reference counts and a diagnostic array. `exitCode(report, failOn)` returns 0 or 1. See the bundled TypeScript declarations.

`location.workflow` and `location.node` are zero-based array indices. A location with no workflow is bundle-wide. Field labels are fixed implementation labels rather than user strings. Reports are intentionally free of raw input values.

Status definitions:

- matched: literal reference or route agrees with provided destination metadata (for routes, no detected conflict).
- bundle: referenced workflow exists inside the bundle, with ID remapping still to verify.
- missing: explicit target category contains no corresponding item.
- unknown: category omitted, comparison unavailable.
- ambiguous: duplicate/overlapping destination or bundle reference.
- rebind: likely credential mapping requires review.
- dynamic: unsupported/computed/unresolved value requires manual review.

These counters count individual reference comparisons, not workflows, and a webhook can have multiple methods. A diagnostic severity is a static triage recommendation. `error` indicates a potential import blocker, `warning` merits review and `info` signals context/coverage.

Top-level invalid data and excessive input cause TypeError; the CLI translates failure to exit code 2. CLI/browser limit combined input to 10 MiB, core bounds workflows/nodes/traversal and diagnostic output. Use parsed JSON rather than objects with getters or functions.

A library consumer preparing files for public reporting should apply their own access controls and never pass credential values.
