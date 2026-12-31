import { analyze, exitCode, type Report, type TargetInventory, type Severity } from '@krunal-vekariya/n8n-export-preflight';
const inventory: TargetInventory = {
  credentials: [{ type: 'fake', id: 'demo' }],
  workflowIds: ['example'],
  nodeTypes: { example: [1] },
  variables: [],
  envNames: [],
  webhooks: [{ method: 'POST', path: 'demo' }]
};
const report: Report = analyze({nodes:[]}, {target: inventory});
const severity: Severity = 'warning';
const failure: 0 | 1 = exitCode(report, severity);
if (failure) console.log(report.diagnostics[0]?.location.node);
