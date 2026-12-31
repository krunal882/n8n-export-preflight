import { analyze, MAX_INPUT_BYTES } from './src/index.js';
const $=id=>document.getElementById(id);
let report;
const sample=[{id:'demo',nodes:[{id:'a',name:'Webhook',type:'n8n-nodes-base.webhook',typeVersion:2,parameters:{httpMethod:'POST',path:'demo-intake'}},{id:'b',name:'Request',type:'n8n-nodes-base.httpRequest',typeVersion:4.2,parameters:{url:'={{ $vars.DEMO_URL }}'},credentials:{httpHeaderAuth:{id:'source-id',name:'Demo header'}}}],connections:{Webhook:{main:[[{node:'Request',type:'main',index:0}]]}}}];
const sampleTarget={credentials:[{type:'httpHeaderAuth',id:'new-id',name:'Demo header'}],nodeTypes:{'n8n-nodes-base.webhook':[2],'n8n-nodes-base.httpRequest':[4.1]},variables:[],webhooks:[{method:'POST',path:'demo-intake'}]};
function error(message){$('error').textContent=message;$('error').hidden=!message;}
function clearReport(){
  report=undefined;$('summary').replaceChildren();$('diagnostics').replaceChildren();
  $('result').hidden=true;$('empty').hidden=false;$('download').disabled=true;
  $('status').textContent='Run an analysis to see findings.';
}
function parse(text){
  try{return JSON.parse(text);}catch{throw new TypeError('Invalid JSON. Check syntax and try again.');}
}
async function files(input,target,array){
  clearReport();error('');
  const items=Array.from(input.files??[]);
  if(!items.length)return;
  if(items.reduce((n,f)=>n+f.size,0)>MAX_INPUT_BYTES){error('File input exceeds 10 MiB.');return;}
  try{
    const values=await Promise.all(items.map(async f=>parse(await f.text())));
    target.value=JSON.stringify(array?values.flat():values[0],null,2);
    if(new TextEncoder().encode(target.value).length>MAX_INPUT_BYTES) throw new TypeError('Formatted input exceeds 10 MiB.');
  }catch{target.value='';error('File input must be valid JSON and within the size limit.');}
}
$('workflow-file').addEventListener('change',()=>files($('workflow-file'),$('workflow'),true));
$('target-file').addEventListener('change',()=>files($('target-file'),$('target'),false));
$('workflow').addEventListener('input',clearReport);
$('target').addEventListener('input',clearReport);
$('example').addEventListener('click',()=>{
  $('workflow').value=JSON.stringify(sample,null,2);$('target').value=JSON.stringify(sampleTarget,null,2);error('');clearReport();
});
$('clear').addEventListener('click',()=>{
  for(const id of ['workflow','target','workflow-file','target-file'])$(id).value='';
  clearReport();error('');
});
$('run').addEventListener('click',()=>{
  clearReport();error('');
  try{
    const first=$('workflow').value,second=$('target').value;
    const enc=new TextEncoder();
    if(enc.encode(first).length+enc.encode(second).length>MAX_INPUT_BYTES)throw new TypeError('Inputs exceed 10 MiB combined.');
    report=analyze(parse(first),{target:second.trim()?parse(second):undefined});
    $('empty').hidden=true;$('result').hidden=false;$('download').disabled=false;
    $('status').textContent=`${report.counts.workflows} workflow(s) · ${report.counts.nodes} node(s) · ${report.status.unknown} unchecked references`;
    for(const [key,value] of Object.entries(report.summary)){
      const tile=document.createElement('div');tile.className='metric';
      const title=document.createElement('span');title.textContent=key;
      const count=document.createElement('strong');count.textContent=String(value);
      tile.append(title,count);$('summary').append(tile);
    }
    render();
  }catch(e){clearReport();error(e instanceof TypeError?e.message:'Analysis failed.');}
});
function render(){
  $('diagnostics').replaceChildren();
  if(!report)return;
  const f=$('severity').value, all=report.diagnostics.filter(d=>f==='all'||d.severity===f);
  for(const item of all.slice(0,500)){
    const el=document.createElement('article');el.className='finding';
    const label=document.createElement('span');label.className='severity '+item.severity;label.textContent=item.severity;
    const code=document.createElement('strong');code.textContent=item.code;
    const msg=document.createElement('p');msg.textContent=item.message;
    const pos=document.createElement('div');pos.className='location';pos.textContent=[item.location.workflow===undefined?'bundle':`workflow[${item.location.workflow}]`,item.location.node===undefined?'':`node[${item.location.node}]`,item.location.field??''].filter(Boolean).join(' ');
    el.append(label,code,msg,pos);$('diagnostics').append(el);
  }
  if(!all.length){const p=document.createElement('p');p.textContent='No findings for this filter. This does not imply runtime safety.';$('diagnostics').append(p);}
  if(all.length>500){const p=document.createElement('p');p.textContent='Showing first 500 findings. Download JSON for all findings.';$('diagnostics').append(p);}
}
$('severity').addEventListener('change',render);
$('download').addEventListener('click',()=>{
  if(!report)return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='migration-preflight-report.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
