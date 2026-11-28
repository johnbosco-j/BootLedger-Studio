import assert from 'node:assert/strict';
import {startup, compare} from '../src/engine.mjs';
import {askOffline, predictIntent} from '../src/offline.mjs';
import {classifyQwen} from './explain.mjs';

const file = '[+script] custom = {\nwaitfor /dev/spectral0 2\nspectral-driver &\n}\n';
const report = startup(file, '/dev/spectral0 = spectral-driver');
assert.equal(report.status, 'HOLD');
const why = askOffline('Why is this release on hold?', report);
assert.match(why.answer,/HOLD/);
assert(why.evidence.some(e=> e.includes('/dev/spectral0') && e.includes('line 2') && e.includes('line(s) 3')));
assert.match(askOffline('What should I change?',report).answer,/PASS/);
assert.match(askOffline('Which file grew?',report).answer,/dumpifs/);
assert.equal(askOffline('Where is the evidence?',report).intent,'evidence');
assert.equal(predictIntent('Buy my guava juice'), 'unknown');
const makeListing = (hex) => 'Offset Size Name\n000000 000008 Image-header mountpoint=/\n000008 000004 Image-directory\n00000c '+hex+' etc/meter.bin\nChecksums: image=0x12345678\n';
const image = compare(makeListing('001000'),makeListing('003000'),'/etc',8192,['/etc/meter.bin']);
const size = askOffline('Which file grew?',image);
assert.match(size.answer,/4,096 B over/);
assert.deepEqual(size.evidence,['/etc/meter.bin — +8,192 B.']);
assert.match(askOffline('Where is the evidence?',image).evidence[1],/Resolved/);
const qwenCalls = [];
const fake = async (url, options) => {
  qwenCalls.push([url,options]);
  return {ok:true, json:async()=>url.endsWith('/tags') ? {models:[{name:'qwen2.5:0.5b',digest:'a8b0c5157701deadbeef'}]} :
    {message:{content:JSON.stringify({intent:'repair'})}}};
};
assert.equal(await classifyQwen('What should I change?', fake),'repair');
assert.deepEqual(qwenCalls.map(([url])=>url),['http://127.0.0.1:11434/api/tags','http://127.0.0.1:11434/api/chat']);
assert.equal(qwenCalls[1][1].redirect,'error');
assert(!qwenCalls[1][1].body.includes('/dev/spectral0'));
await assert.rejects(()=>classifyQwen('status?',async()=>({ok:true,json:async()=>({models:[]})})),/Install/);
console.log('Offline evidence, fallback, learned intents and local adapter protocol checks passed.');
