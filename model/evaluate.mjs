import {readFileSync} from 'node:fs';
import {predictIntent} from '../src/offline.mjs';
const rows = name => readFileSync(new URL(name, import.meta.url),'utf8').trim().split(/\r?\n/).map(r => r.split('\t'));
const training = new Set(rows('train.tsv').map(([,text])=>text.trim().toLowerCase()));
const tally = {};
for (const [expected, text] of rows('eval.tsv')) {
  if (training.has(text.trim().toLowerCase())) throw Error('Train/evaluation overlap: '+ text);
  const actual = predictIntent(text);
  const row = tally[expected] ||= {correct:0, total:0};
  row.total++;
  if (expected === actual) row.correct++;
  else console.log(expected +' -> '+ actual +' | '+ text);
}
console.table(tally);
const total = Object.values(tally).reduce((t,r) => [t[0]+r.correct,t[1]+r.total],[0,0]);
console.log('Correct: '+total.join('/'));
