import {inspectRequest} from '../server/inspect.mjs';

export const config = {runtime:'edge'};

export default async function handle(request) {
  const url = new URL(request.url);
  const route = url.searchParams.get('route');
  const allowed = route === 'health' || route === 'receipts' || /^receipts\/[a-f0-9]{32}$/.test(route || '');
  if (route === 'v1/inspect') return inspectRequest(request);
  if (!allowed) return Response.json({error:'Unknown endpoint.'},{status:404});
  const origin = request.headers.get('origin');
  if (request.method === 'POST' && origin && new URL(origin).host !== url.host) {
    return Response.json({error:'Origin mismatch.'},{status:403});
  }
  const headers = new Headers();
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('content-type',contentType);
  const options = {method:request.method,headers,redirect:'error'};
  if (request.method==='POST') options.body=request.body;
  const result=await fetch('https://bootledger-studio.gladlatch1.chatgpt.site/api/'+route,options);
  return new Response(result.body,{status:result.status,headers:{'content-type':result.headers.get('content-type')||'application/json','cache-control':'no-store'}});
}
