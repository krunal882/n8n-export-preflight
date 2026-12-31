// Dependency-free and shared by the CLI and browser. Never evaluates expressions.
const has = (object, key) => Object.hasOwn(object, key);
const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const literal = v => typeof v === 'string' && v.length > 0 && !v.startsWith('=') && !v.includes('{{');
const id = v => literal(v) ? v : null;
const version = v => typeof v === 'number' && Number.isFinite(v) && v > 0;
const MAX_WORKFLOWS = 1000;
const MAX_NODES = 50000;
const MAX_VISITS = 250000;
const MAX_STRING = 1000000;
const MAX_DIAGNOSTICS = 20000;
const MAX_TARGET_ITEMS = 100000;
const WEBHOOK = 'n8n-nodes-base.webhook';
const EXECUTE = 'n8n-nodes-base.executeWorkflow';
const HTTP_METHODS = new Set(['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS']);
export const REPORT_VERSION = 1;
export const MAX_INPUT_BYTES = 10 * 1024 * 1024;

function fail(message) { throw new TypeError(message); }
function list(value, valid, message) {
  if (!Array.isArray(value) || value.length > MAX_TARGET_ITEMS || !value.every(valid)) fail(message);
  return value;
}

function parseTarget(input) {
  if (input === undefined) return {};
  if (!record(input)) fail('Target inventory must be a JSON object.');
  const out = {};
  if (has(input,'credentials')) {
    out.credentials = list(input.credentials, c => record(c) && literal(c.type) && (literal(c.id) || literal(c.name)) &&
      (!has(c,'id') || literal(c.id)) && (!has(c,'name') || literal(c.name)), 'Target credentials must contain type and ID or name.');
  }
  if (has(input,'workflowIds')) out.workflowIds = new Set(list(input.workflowIds,literal,'Target workflowIds must be an array of literal IDs.'));
  if (has(input,'nodeTypes')) {
    if (!record(input.nodeTypes)) fail('Target nodeTypes must map type to version array.');
    out.nodeTypes = new Map();
    for (const [type, values] of Object.entries(input.nodeTypes)) {
      if (!literal(type)) fail('Target contains invalid node type.');
      out.nodeTypes.set(type, new Set(list(values,version,'Target node versions must be positive numbers.')));
    }
  }
  for (const key of ['variables','envNames']) {
    if (has(input,key)) out[key] = new Set(list(input[key], literal, 'Target variable and environment names must be string arrays.'));
  }
  if (has(input,'webhooks')) out.webhooks = list(input.webhooks, v => record(v) &&
    typeof v.method === 'string' && HTTP_METHODS.has(v.method.toUpperCase()) && literal(v.path) &&
    (!has(v,'workflowId') || literal(v.workflowId)), 'Target webhooks must contain literal method and path.');
  return out;
}

function webhookKey(method,path) {
  const normal = path.replace(/^\/+|\/+$/g,'');
  return JSON.stringify([method.toUpperCase(),normal]);
}
function addIndex(map,key,loc) {
  let previous = map.get(key);
  if (!previous) map.set(key, previous = []);
  previous.push(loc);
}
function expressionRefs(text) {
  if (!text.startsWith('=') || !text.includes('{{')) return [];
  const refs = [];
  // Deliberately only literal dot and quoted bracket references. Expressions are never executed.
  const re = /\$(vars|env)(?:\.([A-Za-z_$][\w$]*)|\[\s*(['"])([A-Za-z_$][\w$.-]*)\3\s*\])/g;
  for (const match of text.matchAll(re)) refs.push([match[1], match[2] ?? match[4]]);
  return refs;
}

/**
 * Compare exported n8n workflow objects against optional manually prepared target inventory.
 * @param {unknown} input
 * @param {{target?: unknown}} [options]
 */
export function analyze(input, options = {}) {
  if (!record(options)) fail('Options must be an object.');
  const workflows = Array.isArray(input) ? input : [input];
  if (workflows.length === 0 || workflows.length > MAX_WORKFLOWS) fail('Supply 1 to 1000 workflow objects.');
  for (const w of workflows) if (!record(w) || !Array.isArray(w.nodes)) fail('Each workflow must be an object with a nodes array.');
  const target = parseTarget(options.target);
  const credentialIdIndex = new Map(), credentialNameIndex = new Map(), targetRoutes = new Map();
  for (const c of target.credentials ?? []) {
    if (id(c.id)) addIndex(credentialIdIndex,JSON.stringify([c.type,c.id]),c);
    if (id(c.name)) addIndex(credentialNameIndex,JSON.stringify([c.type,c.name]),c);
  }
  for (const w of target.webhooks ?? []) {
    const key = webhookKey(w.method,w.path);
    if (!targetRoutes.has(key)) targetRoutes.set(key,new Set());
    targetRoutes.get(key).add(w.workflowId ?? null);
  }
  const diagnostics = [];
  const counts = { workflows:workflows.length, nodes:0, credentialRefs:0, nodeTypeRefs:0, workflowRefs:0, variableRefs:0, envRefs:0, webhooks:0 };
  const status = { matched:0, bundle:0, missing:0, unknown:0, ambiguous:0, rebind:0, dynamic:0 };
  const discovered = { credentialTypes: new Set(), nodeTypes: new Set(), workflowIds:new Set(), variables:new Set(), envNames:new Set(), webhooks:new Set() };
  const bundleIds = new Map();
  const routes = new Map();
  let visits = 0;
  const emit = (code,severity,message,location) => {
    if (diagnostics.length >= MAX_DIAGNOSTICS) fail('Input generates too many diagnostics; split the workflow bundle.');
    diagnostics.push({code,severity,message,location:{...location}});
  };
  const note = (kind,loc,code,message,severity='warning') => {
    status[kind]++;
    if (code) emit(code,severity,message,loc);
  };
  workflows.forEach((w, wi) => {
    const loc = {workflow:wi};
    if (id(w.id)) {
      addIndex(bundleIds,w.id,loc);
      discovered.workflowIds.add(w.id);
    }
    counts.nodes += w.nodes.length;
    if (counts.nodes > MAX_NODES) fail('Workflow bundle exceeds 50,000 nodes.');
  });
  for (const locs of bundleIds.values()) if (locs.length > 1)
    for (const loc of locs) emit('DUPLICATE_WORKFLOW_ID','error','Workflow ID is repeated inside the export bundle.',loc);
  function checkWorkflow(ref,loc) {
    counts.workflowRefs++;
    if (!id(ref)) return note('dynamic',loc,'WORKFLOW_REF_DYNAMIC','Workflow ID is absent or computed; verify its target manually.');
    const bundled = bundleIds.get(ref);
    if (bundled?.length > 1) return note('ambiguous',loc,'WORKFLOW_REF_AMBIGUOUS','Multiple bundled workflows share the referenced ID.','error');
    if (bundled?.length === 1) return note('bundle',loc,'WORKFLOW_REF_IN_BUNDLE','Referenced workflow is in this bundle; confirm imported IDs are remapped.','info');
    if (!target.workflowIds) return note('unknown',loc);
    if (target.workflowIds.has(ref)) return note('matched',loc);
    note('missing',loc,'WORKFLOW_REF_MISSING','Referenced workflow ID is outside the bundle and target inventory.','error');
  }
  function checkCredential(type,credential,loc) {
    counts.credentialRefs++;
    discovered.credentialTypes.add(type);
    if (!record(credential) || (!id(credential.id) && !id(credential.name)))
      return note('dynamic',loc,'CREDENTIAL_REF_UNRESOLVED','Credential reference has no literal ID or name.');
    if (!target.credentials) return note('unknown',loc);
    const sameId = id(credential.id) ? credentialIdIndex.get(JSON.stringify([type,credential.id])) ?? [] : [];
    if (sameId.length > 1) return note('ambiguous',loc,'CREDENTIAL_ID_AMBIGUOUS','Target inventory has duplicate credential IDs of the same type.','error');
    if (sameId.length === 1) {
      if (id(credential.name) && id(sameId[0].name) && credential.name !== sameId[0].name)
        return note('rebind',loc,'CREDENTIAL_NAME_MISMATCH','Target credential shares the ID but has a different name; confirm identity.');
      return note('matched',loc);
    }
    const sameName = id(credential.name) ? credentialNameIndex.get(JSON.stringify([type,credential.name])) ?? [] : [];
    if (sameName.length > 1) return note('ambiguous',loc,'CREDENTIAL_NAME_AMBIGUOUS','Several target credentials share the requested name and type.','error');
    if (sameName.length === 1) return note('rebind',loc,'CREDENTIAL_REBIND','A same-type, same-name credential exists; its ID differs or is absent.');
    note('missing',loc,'CREDENTIAL_MISSING','Credential reference was not found under the same type in the target inventory.','error');
  }
  function checkExpressions(value,loc) {
    const stack = [{value,depth:0}];
    const seen = new WeakSet();
    const seenRefs = new Set();
    while (stack.length) {
      const entry = stack.pop();
      if (++visits > MAX_VISITS || entry.depth > 128) fail('Input exceeds traversal limits.');
      if (typeof entry.value === 'string') {
        if (entry.value.length > MAX_STRING) fail('Input contains an oversized string.');
        for (const [kind, key] of expressionRefs(entry.value)) {
          const dedupe = JSON.stringify([kind,key]);
          if (seenRefs.has(dedupe)) continue;
          seenRefs.add(dedupe);
          const section = kind === 'vars' ? 'variables' : 'envNames';
          discovered[section].add(key);
          counts[kind === 'vars' ? 'variableRefs' : 'envRefs']++;
          if (!target[section]) note('unknown',loc);
          else if (target[section].has(key)) note('matched',loc);
          else note('missing',loc,kind === 'vars' ? 'VARIABLE_MISSING' : 'ENV_NAME_MISSING',
            kind === 'vars' ? 'Literal variable reference not present in target inventory.' : 'Literal environment name not present in target inventory.');
        }
      } else if (entry.value !== null && typeof entry.value === 'object') {
        if (seen.has(entry.value)) fail('Input contains cyclic or shared object references.');
        seen.add(entry.value);
        for (const child of Object.values(entry.value)) stack.push({value:child,depth:entry.depth+1});
      }
    }
  }
  workflows.forEach((w,wi) => {
    const workflowLoc = {workflow:wi};
    if (record(w.settings) && has(w.settings,'errorWorkflow') && w.settings.errorWorkflow !== '') checkWorkflow(w.settings.errorWorkflow,{...workflowLoc,field:'settings.errorWorkflow'});
    const names = new Map();
    const nodeIds = new Map();
    w.nodes.forEach((n,ni) => {
      const loc = {workflow:wi,node:ni};
      if (!record(n)) {emit('NODE_INVALID','error','Node must be a JSON object.',loc);return;}
      if (literal(n.name)) addIndex(names,n.name,loc); else emit('NODE_NAME_INVALID','error','Node needs a literal name.',loc);
      if (id(n.id)) addIndex(nodeIds,n.id,loc);
      if (!literal(n.type) || !version(n.typeVersion)) emit('NODE_TYPE_INVALID','error','Node needs a literal type and positive typeVersion.',loc);
      else {
        counts.nodeTypeRefs++;
        discovered.nodeTypes.add(JSON.stringify([n.type,n.typeVersion]));
        if (!target.nodeTypes) note('unknown',loc);
        else if (target.nodeTypes.get(n.type)?.has(n.typeVersion)) note('matched',loc);
        else note('missing',loc,'NODE_VERSION_MISSING','Requested node type/version is absent from target inventory.','error');
      }
      if (n.disabled === true) {
        emit('DISABLED_NODE','info','Disabled node references are still checked, except webhook routing.',loc);
      }
      if (has(n,'credentials')) {
        if (!record(n.credentials)) emit('CREDENTIALS_INVALID','error','Node credentials must be an object.',loc);
        else for (const [type,cred] of Object.entries(n.credentials)) checkCredential(type,cred,loc);
      }
      const params = record(n.parameters) ? n.parameters : {};
      if (n.type === EXECUTE && (params.source === undefined || params.source === 'database')) {
        const ref = params.workflowId;
        if (record(ref) && ref.mode !== undefined && !['id','list'].includes(ref.mode))
          checkWorkflow(null,{...loc,field:'parameters.workflowId'});
        else checkWorkflow(record(ref) ? ref.value : ref,{...loc,field:'parameters.workflowId'});
      }
      checkExpressions(params,loc);
      if (n.type === WEBHOOK && n.disabled !== true) {
        const raw = params.httpMethod ?? 'GET';
        const methods = Array.isArray(raw) ? raw : [raw];
        counts.webhooks++;
        if (!literal(params.path) || !methods.length || !methods.every(m => typeof m === 'string' && HTTP_METHODS.has(m.toUpperCase())) ||
          params.path.includes(':') || params.path.includes('*')) {
          note('dynamic',loc,'WEBHOOK_DYNAMIC','Webhook method or path requires manual collision review.');
        } else for (const method of new Set(methods.map(m => m.toUpperCase()))) {
          const key = webhookKey(method,params.path);
          discovered.webhooks.add(key);
          addIndex(routes,key,loc);
          if (!target.webhooks) note('unknown',loc);
          else if (targetRoutes.has(key) && (!id(w.id) || targetRoutes.get(key).size > 1 || !targetRoutes.get(key).has(w.id)))
            note('ambiguous',loc,'TARGET_WEBHOOK_COLLISION','Potential literal method/path collision with a target route not identified as this workflow.','error');
          else note('matched',loc);
        }
      }
    });
    for (const locs of names.values()) if (locs.length > 1)
      for (const loc of locs) emit('DUPLICATE_NODE_NAME','error','Node name is repeated inside this workflow.',loc);
    for (const locs of nodeIds.values()) if (locs.length > 1)
      for (const loc of locs) emit('DUPLICATE_NODE_ID','error','Node ID is repeated inside this workflow.',loc);
    if (has(w,'connections') && !record(w.connections)) emit('CONNECTIONS_INVALID','error','Connections must be an object.',workflowLoc);
    if (record(w.connections)) {
      for (const [source,channels] of Object.entries(w.connections)) {
        if (!names.has(source)) emit('CONNECTION_SOURCE_MISSING','error','Connection source does not name an existing node.',workflowLoc);
        if (!record(channels)) {emit('CONNECTION_INVALID','error','Connection channels must be objects.',workflowLoc);continue;}
        for (const outputs of Object.values(channels)) {
          if (!Array.isArray(outputs)) {emit('CONNECTION_INVALID','error','Connection outputs must be arrays.',workflowLoc);continue;}
          for (const edges of outputs) {
            if (!Array.isArray(edges)) {emit('CONNECTION_INVALID','error','Connection edge groups must be arrays.',workflowLoc);continue;}
            for (const edge of edges) {
              if (++visits > MAX_VISITS) fail('Input exceeds traversal limits.');
              if (!record(edge) || !literal(edge.node)) emit('CONNECTION_INVALID','error','Connection target must name a node.',workflowLoc);
              else if (!names.has(edge.node)) emit('CONNECTION_TARGET_MISSING','error','Connection target does not name an existing node.',workflowLoc);
            }
          }
        }
      }
    }
  });
  for (const locs of routes.values()) if (locs.length > 1)
    for (const loc of locs) emit('BUNDLE_WEBHOOK_COLLISION','error','Potential literal method/path collision with another enabled webhook in this bundle.',loc);
  if (status.unknown) emit('TARGET_COVERAGE_INCOMPLETE','info','Some references could not be compared because the relevant target inventory section is absent.',{});
  const summary = {error:0,warning:0,info:0};
  diagnostics.forEach(d => summary[d.severity]++);
  return {reportVersion:REPORT_VERSION,counts,status,distinct:{...Object.fromEntries(Object.entries(discovered).map(([k,v])=>[k,v.size]))},summary,diagnostics};
}

export function exitCode(report, failOn = 'error') {
  if (!['error','warning','none'].includes(failOn)) fail('failOn must be error, warning, or none.');
  return Number(failOn !== 'none' && (report.summary.error > 0 || (failOn === 'warning' && report.summary.warning > 0)));
}
