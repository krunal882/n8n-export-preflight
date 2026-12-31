#!/usr/bin/env node
import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { analyze, exitCode, MAX_INPUT_BYTES } from '../src/index.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const help = `n8n-export-preflight ${version}

Usage:
  n8n-export-preflight <workflow.json|directory> [...files] [options]

Options:
  --target <inventory.json>   Compare against a manually collected target inventory
  --format <text|json>       Human-readable or machine-readable output (default text)
  --fail-on <error|warning|none>  Failure threshold (default error)
  --help                     Show usage
  --version                  Print version

Exit codes: 0 passed threshold, 1 findings at threshold, 2 input or usage error.
Directories are searched recursively in lexical order for .json (symlinks skipped).
Reports omit source identifiers and values; workflow/node positions are zero-based.
This is a static, conservative migration check, not a runtime validation.`;

function options(args) {
  const result = {paths:[],format:'text',failOn:'error',target:undefined};
  const seen = new Set();
  for (let i=0;i<args.length;i++) {
    const a=args[i];
    if (['--target','--format','--fail-on'].includes(a)) {
      if (seen.has(a) || !args[i+1] || args[i+1].startsWith('--')) throw new TypeError('Missing or repeated option value.');
      seen.add(a);
      result[{'--target':'target','--format':'format','--fail-on':'failOn'}[a]]=args[++i];
    } else if (a.startsWith('-')) throw new TypeError('Unknown option.');
    else result.paths.push(a);
  }
  if (!result.paths.length || !['text','json'].includes(result.format) || !['error','warning','none'].includes(result.failOn))
    throw new TypeError('Invalid arguments. Use --help.');
  return result;
}
function main(args) {
  if (args.length===1 && args[0]==='--help') return console.log(help);
  if (args.length===1 && args[0]==='--version') return console.log(version);
  const opts=options(args), skipped=opts.target ? resolve(opts.target) : null;
  const seen=new Set();
  let bytes=0, entries=0;
  const files=[];
  function collect(path,depth=0) {
    if (++entries>10000 || depth>32) throw new TypeError('Directory traversal limit exceeded.');
    const full=resolve(path);
    if (seen.has(full) || full===skipped) return;
    seen.add(full);
    if (seen.size>10000) throw new TypeError('Too many input paths.');
    let stat;
    try{stat=lstatSync(full);}catch{throw new TypeError('An input path could not be accessed.');}
    if (stat.isSymbolicLink()) return;
    if (stat.isDirectory()) {
      let children;
      try{children=readdirSync(full).sort();}catch{throw new TypeError('An input directory could not be listed.');}
      for (const child of children) collect(resolve(full,child),depth+1);
    } else if(stat.isFile() && extname(full).toLowerCase()==='.json') files.push(full);
  }
  function read(path) {
    let buffer;
    try {
      const stat=lstatSync(path);
      if(!stat.isFile() || stat.size>MAX_INPUT_BYTES-bytes) throw new Error();
      buffer=readFileSync(path);
    } catch {throw new TypeError('JSON input unreadable or exceeded the 10 MiB total limit.');}
    bytes+=buffer.length;
    if(bytes>MAX_INPUT_BYTES)throw new TypeError('JSON input exceeded the 10 MiB total limit.');
    try{return JSON.parse(buffer.toString('utf8').replace(/^\uFEFF/,''));}catch{throw new TypeError('An input is not valid JSON.');}
  }
  opts.paths.forEach(p=>collect(p));
  if (!files.length) throw new TypeError('No workflow JSON files found.');
  const workflows=[];
  for (const path of files) {
    const parsed=read(path);
    if(Array.isArray(parsed)) {
      if (workflows.length+parsed.length>1000) throw new TypeError('Too many workflows.');
      workflows.push(...parsed);
    } else workflows.push(parsed);
  }
  const report=analyze(workflows,{target:opts.target ? read(resolve(opts.target)) : undefined});
  if(opts.format==='json') console.log(JSON.stringify(report,null,2));
  else {
    console.log(`Workflows: ${report.counts.workflows}  Nodes: ${report.counts.nodes}  Errors: ${report.summary.error}  Warnings: ${report.summary.warning}  Info: ${report.summary.info}`);
    console.log(Object.entries(report.status).map(([k,v])=>`${k}: ${v}`).join('  '));
    for(const d of report.diagnostics){
      const loc=d.location;
      const pos=[loc.workflow===undefined?'bundle':`workflow[${loc.workflow}]`,loc.node===undefined?'':`node[${loc.node}]`,loc.field??''].filter(Boolean).join(' ');
      console.log(`${d.severity.toUpperCase()} ${d.code} | ${pos} | ${d.message}`);
    }
    console.log('Static inventory comparison only. Verify import ID remapping and runtime credential access on the destination.');
  }
  process.exitCode=exitCode(report,opts.failOn);
}
try {main(process.argv.slice(2));} catch(error){
  // Do not expose parser errors, arbitrary path names or user-supplied content.
  console.error(error instanceof TypeError ? error.message : 'Preflight failed unexpectedly.');
  process.exitCode=2;
}
