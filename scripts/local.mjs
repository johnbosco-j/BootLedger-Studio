import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {Readable} from 'node:stream';
import worker from '../dist/server/index.js';
export function localDatabase(file){
  const db=new DatabaseSync(file);
  const table=db.prepare("SELECT name FROM sqlite_master WHERE name='release_receipts'").get();
  if(!table)db.exec(readFileSync(new URL('../drizzle/0000_release_receipts.sql',import.meta.url),'utf8'));
  return {prepare(sql){
    const statement=db.prepare(sql);
    const bound=(values)=>({bind:(...v)=>bound(v),first:async()=>statement.get(...values)??null,run:()=>({meta:{changes:statement.run(...values).changes}})});
    return bound([]);
  },async batch(queries){
    db.exec('BEGIN IMMEDIATE');
    try{const results=queries.map(v=>v.run());db.exec('COMMIT');return results}catch(err){db.exec('ROLLBACK');throw err}
  },close:()=>db.close()};
}
if(process.argv[1]&&import.meta.url===(await import('node:url')).pathToFileURL(process.argv[1]).href){
  const database=localDatabase(process.env.BOOTLEDGER_DB||'bootledger.sqlite');
  const server=http.createServer(async(req,res)=>{
    try{const options={method:req.method,headers:req.headers};
      if(!['GET','HEAD'].includes(req.method)){options.body=Readable.toWeb(req);options.duplex='half'}
      const response=await worker.fetch(new Request(new URL(req.url,'http://'+req.headers.host),options),{DB:database});
      res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
    }catch{res.writeHead(500);res.end('Unexpected server error')}
  });
  server.listen(Number(process.env.PORT)||4261,'127.0.0.1',()=>console.log('BootLedger Studio at http://127.0.0.1:'+server.address().port));
}
