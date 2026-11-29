export default {async fetch(request,env){
  const url = new URL(request.url);
  const path = url.pathname;
  if(path==='/api/v1/inspect')return inspectRequest(request);
  if(path.startsWith('/api/'))return api(request,env.DB);
  if(!['GET','HEAD'].includes(request.method))return new Response('Method unavailable',{status:405});
  const route = path === '/' && url.searchParams.has('receipt') ? '/receipt.html' : path;
  const asset=assets[route];if(!Array.isArray(asset))return new Response('Page not found',{status:404});
  const [type,content]=asset;
  const headers={'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'no-referrer','cache-control':'no-cache'};
  if(path==='/source.zip')headers['content-disposition']='attachment; filename="BootLedger-Studio.zip"';
  const body=request.method==='HEAD'?null:path==='/source.zip'?Uint8Array.from(atob(content),x=>x.charCodeAt(0)):content;
  return new Response(body,{headers});
}};
