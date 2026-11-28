import { readFileSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { askOffline, answerIntent } from '../src/offline.mjs';

const endpoint = 'http://127.0.0.1:11434';
const tag = 'qwen2.5:0.5b';
const digestPrefix = 'a8b0c5157701';
const intents = ['verdict', 'repair', 'size', 'evidence', 'scope', 'unknown'];

export async function classifyQwen(question, request = fetch) {
  const get = async (path, options = {}) => {
    const response = await request(endpoint + path, { ...options, redirect: 'error', signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw Error('Local Ollama returned HTTP ' + response.status + '.');
    return response.json();
  };
  const {models} = await get('/api/tags');
  const installed = models?.find(m => m.name === tag);
  if (!installed) throw Error('Install ' + tag + ' with Ollama before running this option.');
  if (!installed.digest?.replace(/^sha256:/, '').startsWith(digestPrefix)) {
    throw Error('The installed ' + tag + ' manifest does not match the documented release ' + digestPrefix + '.');
  }
  const body = {
    model: tag, stream: false, options: {temperature: 0, num_predict: 40},
    format: {type:'object', properties:{intent:{type:'string',enum:intents}}, required:['intent'], additionalProperties:false},
    messages: [
      {role:'system', content:'Classify the user question about a QNX static analysis report. Use verdict for cause, status or blockers; repair for corrective actions; size for byte budgets or footprint; evidence for artifact paths and source lines; scope for coverage or guarantees; unknown for unrelated questions. Reply with the JSON intent.'},
      {role:'user', content: question}
    ]
  };
  const response = await get('/api/chat', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
  const value = JSON.parse(response.message.content).intent;
  if (!intents.includes(value)) throw Error('Local Qwen returned an invalid intent.');
  return value;
}

async function main() {
  const args = process.argv.slice(2);
  const useQwen = args[0] === '--qwen';
  if (useQwen) args.shift();
  const [path, ...words] = args;
  const question = words.join(' ').trim();
  if (!path || !question || question.length > 1000) throw Error('Usage: node model/explain.mjs [--qwen] REPORT.json "question" (up to 1000 characters).');
  if (statSync(path).size > 16 * 1024 * 1024) throw Error('Report exceeds the 16 MiB input limit.');
  const payload = JSON.parse(readFileSync(path,'utf8'));
  const report = payload.result || payload.report || payload;
  if (!['startup','image'].includes(report.type) || !Array.isArray(report.checks)) throw Error('Expected a BootLedger Studio analysis JSON export.');
  const intent = useQwen ? await classifyQwen(question) : null;
  const reply = useQwen ? answerIntent(intent, question, report) : askOffline(question, report);
  console.log('Interpretation by ' + (useQwen ? tag + ' (' + digestPrefix + ')' : reply.model));
  console.log(reply.answer);
  for (const row of reply.evidence) console.log('  ' + row);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error => {
  console.error(error.message); process.exitCode = 1;
});
