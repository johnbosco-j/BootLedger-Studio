import {inspectRequest} from '../server/inspect.mjs';

export default async function handle(req,res) {
  const url = new URL(req.url,'https://'+req.headers.host);
  const route = req.query?.route || url.searchParams.get('route');
  const allowed = ['v1/inspect','health','receipts'].includes(route) || /^receipts\/[a-f0-9]{32}$/.test(route || '');
  if (!allowed) return res.status(404).json({error:'Unknown endpoint.'});
  res.setHeader('cache-control','no-store');
  try {
    const origin = req.headers.origin;
    if(req.method==='POST' && origin && new URL(origin).host!==url.host) return res.status(403).json({error:'Origin mismatch.'});
    const headers={'Content-Type':req.headers['content-type']||'application/json'};
    const options={method:req.method,headers};
    if(req.method==='POST') options.body=typeof req.body==='string'?req.body:JSON.stringify(req.body);
    const result=route==='v1/inspect'?await inspectRequest(new Request(url,options)):await fetch('https://bootledger-studio.gladlatch1.chatgpt.site/api/'+route,options);
    res.status(result.status).setHeader('Content-Type',result.headers.get('content-type')||'application/json');
    res.end(await result.text());
  } catch {res.status(503).json({error:'Release service temporarily unavailable.'})}
}
