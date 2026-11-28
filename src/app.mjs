import {example} from './example.mjs';
import {askOffline} from './offline.mjs';
const $=id=>document.getElementById(id);
function el(tag,text,cls){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node}
const fields={startup:['buildfile','bindings'],image:['base','candidate','scope','budget','required']};
const seeded={startup:true,image:true};
let mode='startup',current=null,active=null,revision=0;
const num=v=>v.toLocaleString('en-US');
const bytes=v=>Math.abs(v)>=1024?(v/1024).toLocaleString('en-US',{maximumFractionDigits:2})+' KiB':num(v)+' B';
function metric(value,label){const box=el('div');box.append(el('strong',value),el('small',label));return box}
function download(name,body,type){const url=URL.createObjectURL(new Blob([body],{type}));const link=el('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),5000)}
function fill(which){for(const id of fields[which])$(id).value=String(example[id]);seeded[which]=true}
function clear(){
  revision++;active?.terminate();active=null;current=null;
  $('verdict').className='verdict';$('decision').textContent='Ready';$('summary').textContent='Run inspection to evaluate these inputs.';$('metrics').replaceChildren();$('traceBody').replaceChildren(el('p','The event view updates after inspection.'));
  $('origin').textContent=seeded[mode]?'Example inputs':'Your inputs';$('details').hidden=true;$('run').disabled=false;$('error').textContent='';$('traceMeta').textContent='';
}
function evidence(text,detail,status,tone){const row=el('div',undefined,'entry');row.append(el('code',text),el('span',detail,'muted'),el('span',status,'pill '+tone));return row}
function event(line,command,state,tone){const row=el('div',undefined,'event');row.append(el('span','L'+line,'line'),el('i',undefined,tone),el('code',command),el('span',state,'meta'));return row}
function paintStartup(r){
  const events=new Map();
  for(const c of r.checks){
    for(const line of c.starts)events.set(line,event(line,c.provider,'Provider launch','ok'));
    if(c.wait)events.set(c.wait,event(c.wait,c.command+' '+c.device,c.state,c.state==='Ordered'?'ok':'fail'));
  }
  for(const u of r.unmapped)events.set(u.line,event(u.line,u.command+' '+u.path,'Unmapped','warn'));
  const ordered=[...events].sort(([a],[b])=>a-b);$('traceBody').replaceChildren(...ordered.slice(0,6).map(x=>x[1]));if(!ordered.length)$('traceBody').append(el('p','No mapped launch or readiness event found.'));
  $('traceMeta').textContent=ordered.length>6?'First 6 of '+ordered.length+' events':'Source-line order';
  for(const c of r.checks.slice(0,120))$('findings').append(evidence(c.device,c.provider+' · launch '+(c.starts.map(l=>'L'+l).join(', ')||'missing')+' · '+(c.command||'wait')+' '+(c.wait?'L'+c.wait:'missing'),c.state,c.state==='Ordered'?'ok':'warn'));
  for(const u of r.unmapped.slice(0,120))$('findings').append(evidence(u.path,u.command+' on L'+u.line,'Outside device map','warn'));
  if(r.repair){
    const p=el('div',undefined,'repairbox'), source=$('buildfile').value.split(/\r?\n/);
    p.append(el('h3','Rechecked repair · '+r.repair.status),el('p','Review the adjacent-line reorder. Rebuild and boot the target to verify runtime behavior.'));
    for(const [a,b] of r.repair.edits.slice(0,6))p.append(el('code','L'+a+'  '+source[b-1].trim()+'\nL'+b+'  '+source[a-1].trim()));
    const get=el('button','Download repaired .build');get.onclick=()=>download('bootledger-repaired.build',r.repair.source,'text/plain');const use=el('button','Inspect repaired copy');use.onclick=()=>{$('buildfile').value=r.repair.source;seeded.startup=false;run()};
    p.append(get,document.createTextNode(' '),use);$('repair').append(p);
  }
}
function paintImage(r){
  $('traceMeta').textContent='By absolute payload change';const deltas=r.changes.filter(c=>c.inScope&&c.delta!==0).slice(0,5);
  for(const c of deltas){const row=el('div',undefined,'delta'),bar=el('div',undefined,'bar'),i=el('i');i.style.width=100*Math.abs(c.delta/deltas[0].delta)+'%';bar.append(i);row.append(el('code',c.path),el('span',(c.delta>0?'+':'')+bytes(c.delta),'meta'),bar);$('traceBody').append(row)}
  if(!deltas.length)$('traceBody').append(el('p','No logical payload size changes in scope.'));
  $('findings').append(evidence(r.scope,bytes(r.after)+' candidate / '+bytes(r.budget)+' budget',r.after>r.budget?'Over budget':'Within budget',r.after>r.budget?'fail':'ok'));
  for(const c of r.checks.slice(0,120))$('findings').append(evidence(c.path,'Candidate endpoint · '+c.after.path,c.after.state,c.after.state==='Resolved'?'ok':'fail'));
  for(const c of r.changes.slice(0,60))$('findings').append(evidence(c.path,(c.before?.target||c.before?.kind||'absent')+' → '+(c.after?.target||c.after?.kind||'absent'),(c.delta>0?'+':'')+bytes(c.delta),''));
}
function display(payload){
  current=payload;const r=payload.result,rc=payload.receipt;
  $('verdict').className='verdict '+r.status.toLowerCase();$('decision').textContent={HOLD:'Release on hold',PASS:'Checks passed',REVIEW:'Review needed'}[r.status];
  $('summary').textContent=r.type==='startup'?(r.checks.find(c=>c.state==='Wait before launch')?r.checks.find(c=>c.state==='Wait before launch').device+' is awaited before its provider launches.':rc.issues?num(rc.issues)+' declared or unmapped checks need attention.':'The declared device checks follow their providers in this script.'):(r.after>r.budget?bytes(r.after-r.budget)+' over the scoped payload budget.':'Candidate payload is within the scoped budget.')+' '+r.checks.filter(c=>c.after.state!=='Resolved').length+' unresolved required paths.';
  $('metrics').replaceChildren(...(r.type==='startup'?[metric(num(r.events),'Script events'),metric(num(rc.checks),'Checks'),metric(num(rc.issues),'Issues')]:[metric(bytes(r.before),'Baseline'),metric(bytes(r.after),'Candidate'),metric(num(rc.issues),'Issues')]));
  $('traceBody').replaceChildren();$('findings').replaceChildren();$('repair').replaceChildren();$('answer').replaceChildren();$('shared').replaceChildren();$('share').disabled=false;$('details').hidden=false;
  if(r.type==='startup')paintStartup(r);else paintImage(r);
  if(r.checks.length>120||(r.changes?.length??0)>60||(r.unmapped?.length??0)>120)$('findings').append(el('p','The JSON export includes the full result set.'));
}
function run(){
  clear();const ticket=revision;$('run').disabled=true;$('summary').textContent='Inspecting inputs…';
  try{
    const worker=new Worker('/thread.mjs',{type:'module'});active=worker;
    const finish=()=>{worker.terminate();active=null;$('run').disabled=false};
    const fail=msg=>{finish();$('decision').textContent='Input needed';$('summary').textContent='Correct the input and run inspection again.';$('error').textContent=msg};
    worker.onmessage=({data})=>{if(ticket!==revision)return;if(data.error)fail(data.error);else{finish();display(data)}};
    worker.onerror=()=>{if(ticket===revision)fail('The analysis module could not load. Refresh and try again.')};
    worker.postMessage({mode,inputs:Object.fromEntries(fields[mode].map(id=>[id,$(id).value]))});
  }catch(err){$('run').disabled=false;$('error').textContent=err.message}
}
function select(which){
  mode=which;for(const key of Object.keys(fields)){$(key+'Tab').setAttribute('aria-pressed',String(key===mode));$(key+'Inputs').hidden=key!==mode}
  $('inputTitle').textContent=mode==='startup'?'Buildfile and device contract':'Image listings and release policy';$('traceTitle').textContent=mode==='startup'?'Sequence trace':'Payload changes';
  run();
}
$('inspect').onsubmit=e=>{e.preventDefault();run()};
for(const key of Object.keys(fields)){
  fill(key);$(key+'Tab').onclick=()=>select(key);
  for(const id of fields[key])$(id).oninput=()=>{seeded[key]=false;clear()};
}
for(const f of document.querySelectorAll('[data-for]'))f.onchange=async()=>{
  const file=f.files[0],which=mode,ticket=revision;f.value='';if(!file)return;
  const id=f.dataset.for;try{
    if(file.size>Number($(id).maxLength))throw Error('File exceeds this input’s size limit.');
    const text=await file.text();if(mode!==which||ticket!==revision)return;$(id).value=text;seeded[mode]=false;clear();
  }catch(err){$('error').textContent=err.message}
};
$('example').onclick=()=>{fill(mode);run()};
$('download').onclick=()=>{if(!current)return;const {repair,...report}=current.result;
  const safeReport=repair?{...report,repair:{edits:repair.edits,status:repair.status}}:report;
  download('bootledger-'+mode+'.json',JSON.stringify({schema:1,receipt:current.receipt,report:safeReport},null,2),'application/json')};
$('ask').onsubmit=e=>{e.preventDefault();if(!current)return;const res=askOffline($('prompt').value,current.result);
  $('answer').replaceChildren(el('p',res.answer,'answer'),...res.evidence.map(item=>el('div',item,'meta')))};
$('share').onclick=async()=>{
  if(!current)return;const ticket=revision;$('share').disabled=true;$('shared').textContent='Saving receipt…';
  try{
    const response=await fetch('/api/receipts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(current.receipt)});
    const data=await response.json();if(ticket!==revision)return;if(!response.ok)throw Error(data.error||'Could not save receipt.');
    const a=el('a','Open shared receipt');a.href='/?receipt='+data.id;a.target='_blank';a.rel='noopener';
    const copy=el('button','Copy link');copy.onclick=async()=>{try{await navigator.clipboard.writeText(a.href);copy.textContent='Copied'}catch{$('shared').append(el('code',a.href))}};
    $('shared').replaceChildren(a,document.createTextNode(' '),copy);
  }catch(err){if(ticket===revision){$('shared').textContent=err.message;$('share').disabled=false}}
};
async function readReceipt(id){
  const panel=$('receiptView');panel.hidden=false;panel.textContent='Loading shared receipt…';
  try{if(!/^[a-f0-9]{32}$/.test(id))throw Error('Invalid receipt link.');
    const resp=await fetch('/api/receipts/'+id);const data=await resp.json();if(!resp.ok)throw Error(data.error);
    panel.replaceChildren(el('div','Shared release receipt','eyebrow'),el('h2',data.verdict+' · '+(data.mode==='image'?'Image comparison':'Startup sequence')),
      el('p',num(data.checks)+' checks · '+num(data.issues)+' issues · '+new Date(data.created*1000).toLocaleString()),el('code','Input fingerprint '+data.fingerprint),el('p','This author-shared summary expires after 30 days. Match the fingerprint against the exported report.'));
  }catch(err){panel.textContent=err.message}
}
select('startup');const shared=new URL(location.href).searchParams.get('receipt');if(shared)readReceipt(shared);
