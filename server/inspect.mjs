import {analyze} from '../src/analyze.mjs';
export async function inspectRequest(request){
  const send=(body,status)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
  if(request.method!=='POST')return send({error:'Use POST.'},405);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return send({error:'Use application/json.'},415);
  if(!request.body)return send({error:'No JSON body.'},400);
  const reader=request.body.getReader(),chunks=[];let bytes=0;
  for(;;){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;
    if(bytes>262144){await reader.cancel();return send({error:'API input limit is 256 KiB.'},413)}chunks.push(value)}
  try{
    const {mode,inputs}=JSON.parse(await new Blob(chunks).text());
    const required=mode==='startup'?['bindings','buildfile']:mode==='image'?['base','budget','candidate','required','scope']:null;
    if(!required||!inputs||typeof inputs!=='object'||Object.keys(inputs).sort().join()!==required.join())throw Error('Supply mode and the documented text input fields.');
    for(const [key,value] of Object.entries(inputs)){
      if(typeof value!=='string'||value.length>262144||value.split('\n',2002).length>2000)throw Error('Use text inputs of up to 2,000 lines.');
      if(['bindings','required'].includes(key)&&value.split('\n',130).length>128)throw Error('Use up to 128 policy lines.');
    }
    const {result,receipt}=await analyze(mode,inputs);return send({schema:1,result,receipt},200);
  }catch(err){return send({error:err.message},400)}
}
