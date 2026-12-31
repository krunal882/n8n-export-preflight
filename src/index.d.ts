export type Severity = 'error' | 'warning' | 'info';
export type FailOn = 'error' | 'warning' | 'none';
export interface TargetInventory {
  credentials?: { type: string; id?: string; name?: string }[];
  workflowIds?: string[];
  nodeTypes?: Record<string, number[]>;
  variables?: string[];
  envNames?: string[];
  webhooks?: { method: string; path: string; workflowId?: string }[];
}
export interface Diagnostic {
  code: string;
  severity: Severity;
  message: string;
  location: { workflow?: number; node?: number; field?: string };
}
export interface Report {
  reportVersion: 1;
  counts: Record<'workflows' | 'nodes' | 'credentialRefs' | 'nodeTypeRefs' | 'workflowRefs' | 'variableRefs' | 'envRefs' | 'webhooks', number>;
  status: Record<'matched' | 'bundle' | 'missing' | 'unknown' | 'ambiguous' | 'rebind' | 'dynamic', number>;
  distinct: Record<'credentialTypes' | 'nodeTypes' | 'workflowIds' | 'variables' | 'envNames' | 'webhooks', number>;
  summary: Record<Severity, number>;
  diagnostics: Diagnostic[];
}
export const REPORT_VERSION: 1;
export const MAX_INPUT_BYTES: number;
/** Analyze one workflow object or a list of workflows. Unknown input is validated. Throws TypeError for invalid top-level inputs or exceeded limits. */
export function analyze(input: unknown, options?: { target?: unknown }): Report;
export function exitCode(report: Report, failOn?: FailOn): 0 | 1;
