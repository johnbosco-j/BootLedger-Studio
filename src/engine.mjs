// These analyzers operate on text and never execute a buildfile.
const requireValue = (ok,msg) => { if(!ok) throw Error(msg) };
export function deviceMap(text) {
  const pairs=new Map();
  for(const [i,raw] of text.split(/\r?\n/).entries()) {
    const line=raw.trim(); if(!line || line.startsWith('#')) continue;
    const match=line.match(/^(\/dev\/[\w./+-]+)\s*=\s*([\w.+-]+)$/);
    requireValue(match && !match[1].split('/').some(x=>x==='..'||x==='.'),'Device mapping '+(i+1)+' should be /dev/path = executable');
    requireValue(!['waitfor','reopen','display_msg','procmgr_symlink'].includes(match[2]),'Declare a provider executable, not a built-in command.');
    requireValue(!pairs.has(match[1]),'Duplicate mapping: '+match[1]);pairs.set(match[1],match[2]);
  }
  requireValue(pairs.size>0,'Declare at least one required device and its provider.');return pairs;
}
function words(line) {
  let quote='',word='',tokens=[],escape=false;
  const flush=()=>{if(word) tokens.push(word);word=''};
  for(const c of line) {
    if(escape){word+=c;escape=false;continue}
    if(c==='\\' && quote!=="'"){escape=true;continue}
    if(quote){if(c===quote)quote='';else word+=c;continue}
    if(c==='"'||c==="'"){quote=c;continue}
    if(c==='#'&&!word)break;
    if(/\s/.test(c)){flush();continue}word+=c;
  }
  requireValue(!quote&&!escape,'Unsupported unfinished quote or continuation in startup block.');flush();return tokens;
}
function extract(text){
  let block='',found=0,events=[];const lines=text.split(/\r?\n/);
  for(let i=0;i<lines.length;i++){
    const s=lines[i].trim();if(!s||s.startsWith('#'))continue;
    if(!block){
      const attrs=[...s.matchAll(/\[([^\]]*)\]/g)].flatMap(m=>m[1].split(/\s+/));
      requireValue(!attrs.includes('+include'),'Expand [+include] inputs before importing the buildfile.');
      if(/=\s*\{\s*(?:#.*)?$/.test(s)){
        block=attrs.includes('+script')?'startup':'other';if(block==='startup')found++;
      }
      continue;
    }
    if(/^\}\s*(?:#.*)?$/.test(s)){block='';continue}
    if(block!=='startup')continue;
    if (/^(?:\[[^\]]+\]\s*)*\[[^\]]*\+external[^\]]*\]/.test(s)) throw Error('External command semantics need manual review on line '+(i+1));
    let args=words(s.replace(/^(?:\[[^\]]+\]\s*)+/,''));
    while(args.length&&/^\w+=/.test(args[0]))args.shift();
    if(args.length)events.push({line:i+1,cmd:args[0],args:args.slice(1)});
  }
  requireValue(found===1&&!block,'Provide one complete inline [+script] block in an expanded QNX buildfile.');
  return {events,lines};
}
export function startup(text,mapText,preview=true){
  const bindings=deviceMap(mapText),{events,lines}=extract(text),checks=[],other=[],edits=[];
  const byProgram=new Map(),waits=new Map();
  for(const e of events){
    if(['waitfor','reopen'].includes(e.cmd)){
      if(e.cmd==='reopen'&&!e.args.length)e.args=['/dev/console'];
      const [path,t='5.0']=e.args;
      requireValue(path?.startsWith('/')&&!path.includes('$')&&e.args.length<=2&&/^\d+(?:\.\d)?$/.test(t),'Invalid or dynamic readiness command on line '+e.line);
      const item={line:e.line,command:e.cmd,timeout:Number(t)};
      if(!bindings.has(path))other.push({...item,path});
      if(!waits.has(path))waits.set(path,[]);waits.get(path).push(item);
    } else {
      const name=e.cmd.split('/').pop(); if(!byProgram.has(name))byProgram.set(name,[]);byProgram.get(name).push(e.line);
    }
  }
  for(const [device,provider] of bindings){
    const starts=byProgram.get(provider)||[],start=starts.length===1?starts[0]:null;
    for(const w of waits.get(device)||[{}]){
      const state=!starts.length?'Provider missing':starts.length>1?'Ambiguous provider':!w.line?'Readiness check missing':w.line<start?'Wait before launch':'Ordered';
      checks.push({device,provider,start,starts,wait:w.line??null,timeout:w.timeout??null,command:w.command??null,state});
      if(state==='Wait before launch'&&w.command==='waitfor'&&start===w.line+1)edits.push([w.line,start]);
    }
  }
  const blocked=checks.some(c=>!['Ordered','Ambiguous provider'].includes(c.state));
  const result={type:'startup',status:blocked?'HOLD':other.length||checks.some(c=>c.state==='Ambiguous provider')?'REVIEW':'PASS',checks,unmapped:other,lines:lines.length,events:events.length};
  if(preview&&edits.length){
    const copy=[...lines];for(const [a,b] of edits)[copy[a-1],copy[b-1]]=[copy[b-1],copy[a-1]];
    const source=copy.join(text.includes('\r\n')?'\r\n':'\n');result.repair={source,status:startup(source,mapText,false).status,edits};
  }return result;
}
function absolute(path){
  requireValue(typeof path==='string'&&path.startsWith('/')&&!path.startsWith('//')&&!path.split('/').some(x=>x==='..'||x==='.')&&!/[\x00-\x1f]/.test(path),'Invalid target path: '+path);
  return '/'+path.split('/').filter(Boolean).join('/');
}
export function inventory(text){
  const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  requireValue(/^Offset\s+Size\s+Name$/.test(lines[0])&&/^Checksums:\s+image=0x[\da-f]+(?:\s+startup=0x[\da-f]+)?$/i.test(lines.at(-1)),'Expected complete plain dumpifs output, including the checksum footer.');
  let mount=null,directory=false;const entries=new Map();
  for(const line of lines.slice(1,-1)){
    const m=line.match(/^([\da-f]+|-+)\s+([\da-f]+|-+)\s+(.+)$/i);requireValue(m,'Unsupported listing row: '+line);
    const [,offset,size,name]=m;
    if(name.startsWith('Image-header mountpoint=')){requireValue(mount===null,'Duplicate image header');mount=absolute(name.slice(24));continue}
    if(!mount&&(/^(Startup-header |startup-)/.test(name)||['*.boot','startup.*'].includes(name)))continue;
    requireValue(mount,'Missing image header');
    if(name==='Image-directory'){directory=true;continue}if(name==='Root-dirent')continue;
    const sep=name.indexOf(' -> '),isLink=offset.startsWith('-')&&sep>=0;
    const path=absolute((mount==='/'?'':mount)+'/'+(isLink?name.slice(0,sep):name).replace(/^\/+/,''));requireValue(!entries.has(path),'Duplicate entry: '+path);
    let item;
    if(isLink){item={kind:'link',bytes:0,target:name.slice(sep+4)};requireValue(item.target,'Empty link target')}
    else if(offset.startsWith('-')&&size.startsWith('-'))item={kind:'dir',bytes:0};
    else{requireValue(!offset.startsWith('-')&&!size.startsWith('-'),'Unsupported entry: '+path);item={kind:'file',bytes:parseInt(size,16)};requireValue(Number.isSafeInteger(item.bytes),'Unsupported file size')}
    entries.set(path,item);
  }
  requireValue(mount&&directory,'Incomplete IFS listing');const dirs=new Set(['/',mount]);
  for(const path of entries.keys()){
    let parent=path;while(parent.lastIndexOf('/')>0){parent=parent.slice(0,parent.lastIndexOf('/'));if(dirs.has(parent))break;dirs.add(parent)}
  }
  for(const d of dirs){requireValue(!entries.has(d)||entries.get(d).kind==='dir','Path also used as directory: '+d);entries.set(d,{kind:'dir',bytes:0})}
  return entries;
}
function resolve(entries,input){
  let todo=input.split('/').filter(Boolean),parts=[],hops=0;
  while(todo.length){
    const part=todo.shift();if(!part||part==='.')continue;if(part==='..'){parts.pop();continue}parts.push(part);
    const path='/'+parts.join('/'),entry=entries.get(path);if(!entry)return {state:'Missing',path};
    if(entry.kind==='link'){
      if(++hops>40)return {state:'Link loop or limit',path};
      parts.pop();if(entry.target.startsWith('/'))parts=[];todo=entry.target.split('/').concat(todo);
    }else if(todo.length&&entry.kind!=='dir')return {state:'Not a directory',path};
  }
  const path='/'+parts.join('/');return {state:entries.get(path)?.kind==='file'?'Resolved':'Directory',path};
}
export function compare(base,candidate,scope,budget,required){
  const old=inventory(base),now=inventory(candidate);scope=absolute(scope);
  requireValue(now.get(scope)?.kind==='dir','Candidate scope must exist as a directory.');requireValue(Number.isSafeInteger(budget)&&budget>=0,'Budget must be a nonnegative whole number of bytes.');
  const scoped=p=>scope==='/'||p===scope||p.startsWith(scope+'/');
  const total=m=>[...m].reduce((n,[p,v])=>n+(scoped(p)?v.bytes:0),0);
  const checks=[...new Set(required.map(p=>p.trim()).filter(Boolean).map(absolute))].map(path=>({path,...{before:resolve(old,path),after:resolve(now,path)}}));
  const changes=[];for(const path of new Set([...old.keys(),...now.keys()])){
    const before=old.get(path)??null,after=now.get(path)??null;
    if(JSON.stringify(before)!==JSON.stringify(after))changes.push({path,before,after,delta:(after?.bytes||0)-(before?.bytes||0),inScope:scoped(path)});
  }changes.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)||a.path.localeCompare(b.path));
  const after=total(now),before=total(old);return {type:'image',status:after<=budget&&checks.every(c=>c.after.state==='Resolved')?'PASS':'HOLD',scope,budget,after,before,checks,changes};
}
