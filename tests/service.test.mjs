import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {localDatabase} from '../scripts/local.mjs';
import worker from '../dist/server/index.js';
import {analyze} from '../src/analyze.mjs';
import {example} from '../src/example.mjs';
const fresh={buildfile:'[+script] .script = {\nwaitfor /dev/encoder7 1.5\nrobot-encoder --unit 7 &\n}\n',bindings:'/dev/encoder7 = robot-encoder'};
const req=(endpoint,method='GET',obj)=>new Request('http://test'+endpoint,{method,...(obj?{headers:{'Content-Type':'application/json'},body:JSON.stringify(obj)}:{})});
test('A fresh device fails and its saved repair passes independently',async()=>{
  const {receipt,result}=await analyze('startup',fresh);assert.equal(receipt.verdict,'HOLD');assert.equal(result.checks[0].wait,2);
  const fixed=await analyze('startup',{...fresh,buildfile:result.repair.source});assert.equal(fixed.receipt.verdict,'PASS');assert.notEqual(receipt.fingerprint,fixed.receipt.fingerprint);
});
test('An unknown readiness barrier requests review',async()=>{
  const fixed={...fresh,buildfile:'[+script] .script = {\nrobot-encoder &\nwaitfor /dev/encoder7\nreopen\n}\n'};
  assert.equal((await analyze('startup',fixed)).result.status,'REVIEW');
});
test('A missing provider holds; ambiguous launches request review',async()=>{
  assert.equal((await analyze('startup',{...fresh,buildfile:fresh.buildfile.replace('robot-encoder','other')})).result.status,'HOLD');
  assert.equal((await analyze('startup',{...fresh,buildfile:fresh.buildfile.replace('}\n','robot-encoder &\n}\n')})).result.status,'REVIEW');
});
test('Image policy locates broken relative link and logical growth',async()=>{
  const result=await analyze('image',{base:example.base,candidate:example.candidate,scope:example.scope,budget:String(example.budget),required:example.required});
  assert.equal(result.result.after,83968);assert.equal(result.result.before,18432);assert.equal(result.receipt.issues,2);assert.equal(result.result.checks[0].after.state,'Missing');
});
test('Worker handles routes, bounded API and persisted receipts',async()=>{
  const folder=mkdtempSync(path.join(tmpdir(),'studio-test-'));const filename=path.join(folder,'test.sqlite');let DB=localDatabase(filename);
  try{
    for(const route of ['/','/app.mjs','/thread.mjs','/guide','/source.zip','/api/health'])assert.equal((await worker.fetch(req(route),{DB})).status,200,route);
    const run=await (await worker.fetch(req('/api/v1/inspect','POST',{mode:'startup',inputs:fresh}),{DB})).json();
    assert.equal(run.receipt.verdict,'HOLD');
    assert.equal((await worker.fetch(req('/api/v1/inspect','POST',{mode:'startup',inputs:{...fresh,buildfile:'bad'}}),{DB})).status,400);
    assert.equal((await worker.fetch(req('/api/receipts','POST',{...run.receipt,source:'private'}),{DB})).status,400);
    const res=await worker.fetch(req('/api/receipts','POST',run.receipt),{DB});assert.equal(res.status,201);
    const saved=await res.json();DB.close();DB=localDatabase(filename);
    const record=await (await worker.fetch(req('/api/receipts/'+saved.id),{DB})).json();assert.equal(record.fingerprint,run.receipt.fingerprint);assert.equal(record.verdict,'HOLD');
    assert.equal((await worker.fetch(req('/api/receipts/'+('1'.repeat(32))),{DB})).status,404);
    await DB.prepare('UPDATE release_receipts SET created=0 WHERE id=?').bind(saved.id).run();
    assert.equal((await worker.fetch(req('/api/receipts/'+saved.id),{DB})).status,404);
  }finally{DB.close();rmSync(folder,{recursive:true,force:true})}
});
test('Shared receipt URLs have a dedicated page and never mount an example inspection',async()=>{
  const response=await worker.fetch(req('/?receipt='+'7'.repeat(32)),{});
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/src="\/receipt.mjs"/);
  assert.doesNotMatch(html,/id="buildfile"|src="\/app.mjs"/);
});
