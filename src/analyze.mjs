import {startup,compare} from './engine.mjs';
export async function analyze(mode,input){
  const values=Object.entries(input);
  for(const [key,v] of values){
    if(typeof v!=='string')throw Error('Text input required for '+key);
    const cap=['buildfile','base','candidate'].includes(key)?2097152:16000;
    if(v.length>cap||v.split('\n',20002).length>20000||v.includes('\0'))throw Error('Use plain text within the 2 MiB and 20,000 line limits.');
  }
  const result=mode==='startup'?startup(input.buildfile,input.bindings):compare(input.base,input.candidate,input.scope,input.budget.trim()===''?NaN:Number(input.budget),input.required.split('\n'));
  const canonical=JSON.stringify([mode,Object.entries(input).sort(([a],[b])=>a.localeCompare(b))]);
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical));
  const fingerprint=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
  const issues=mode==='startup'?result.checks.filter(c=>c.state!=='Ordered').length+result.unmapped.length:result.checks.filter(c=>c.after.state!=='Resolved').length+Number(result.after>result.budget);
  const checks=result.checks.length+(mode==='startup'?result.unmapped.length:1);
  return {result,receipt:{mode,verdict:result.status,checks,issues,fingerprint}};
}
