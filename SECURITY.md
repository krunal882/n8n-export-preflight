# Security

This project runs locally and does not require secrets. Do not attach production workflow exports, destination inventories with secret values, account tokens or real customer data to issues.

Report potential vulnerabilities through a private GitHub vulnerability report when that option is available. If it is not available, ask for a private contact channel with a general description containing no exploit payload or sensitive data.

The initial release uses no runtime npm dependencies. Analysis never evaluates n8n expressions, imports workflow code, or connects to the target. Reports omit source values and use fixed messages. This does not constitute an independent security audit, nor does it guarantee that every local export is safe to share.
