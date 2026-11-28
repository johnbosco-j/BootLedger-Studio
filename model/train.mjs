import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { features } from '../src/offline.mjs';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const training = read('train.tsv');
const rows = training.trim().split(/\r?\n/).map(row => row.split('\t'));
if (new Set(rows.map(([, text]) => text.trim().toLowerCase())).size !== rows.length) throw Error('Duplicate training phrase');
const vectors = rows.map(([intent, text]) => [intent, features(text)]);
const frequencies = new Map();
for (const [, vector] of vectors) for (const key of vector.keys()) frequencies.set(key, (frequencies.get(key) || 0) + 1);
const idf = Object.fromEntries([...frequencies].map(([k, n]) => [k, Math.log((1 + rows.length) / (1 + n)) + 1]));
const centroids = {};
for (const [intent, vector] of vectors) {
  const centroid = centroids[intent] ||= {};
  const weighted = [...vector].map(([k, n]) => [k, n * idf[k]]);
  const norm = Math.sqrt(weighted.reduce((sum, [, n]) => sum + n * n, 0));
  for (const [k, n] of weighted) centroid[k] = (centroid[k] || 0) + n / norm;
}
for (const centroid of Object.values(centroids)) {
  const norm = Math.sqrt(Object.values(centroid).reduce((sum, n) => sum + n * n, 0));
  for (const k of Object.keys(centroid)) centroid[k] = Number((centroid[k] / norm).toFixed(6));
}
for (const k of Object.keys(idf)) idf[k] = Number(idf[k].toFixed(6));
const model = { name: 'BootLedger Intent 1', method: 'tf-idf nearest centroid', trainingCount: rows.length,
  trainingSha256: createHash('sha256').update(training).digest('hex'), idf, centroids };
writeFileSync(new URL('../src/model-data.mjs', import.meta.url), 'export default ' + JSON.stringify(model) + ';\n');
console.log('Trained ' + rows.length + ' queries with ' + Object.keys(idf).length + ' features across ' + Object.keys(centroids).length + ' intents.');
