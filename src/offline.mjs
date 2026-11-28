import model from './model-data.mjs';

const stop = new Set(('a an the is are was were be been being my this these that those your ' +
  'me i you we us it its in of to do does did can could would should will have has as for and or ' +
  'on at with from by give show tell which what how where why about who our').split(' '));

export function features(text) {
  const vector = new Map();
  const add = (key, value) => vector.set(key, (vector.get(key) || 0) + value);
  for (const token of text.toLowerCase().match(/[a-z]+/g) || []) {
    if (stop.has(token) || token.length < 2) continue;
    add('w:' + token, 1);
    const padded = '^' + token + '$';
    for (let i = 0; i + 3 <= padded.length; i++) add('c:' + padded.slice(i, i + 3), 0.25);
  }
  return vector;
}

export function predictIntent(text, weights = model) {
  if (typeof text !== 'string' || text.length > 1000) return 'unknown';
  const vector = [];
  let magnitude = 0;
  let knownWords = 0;
  for (const [key, value] of features(text)) {
    const idf = weights.idf[key];
    if (!idf) continue;
    if (key.startsWith('w:')) knownWords++;
    const weight = value * idf;
    magnitude += weight * weight;
    vector.push([key, weight]);
  }
  if (!knownWords || !magnitude) return 'unknown';
  const scores = Object.entries(weights.centroids).map(([intent, centroid]) => {
    const dot = vector.reduce((sum, [key, value]) => sum + (centroid[key] || 0) * value, 0);
    return [intent, dot / Math.sqrt(magnitude)];
  }).sort((left, right) => right[1] - left[1]);
  return scores[0][1] >= 0.12 && scores[0][1] - scores[1][1] >= 0.015 ? scores[0][0] : 'unknown';
}

const bytes = n => n.toLocaleString('en-US') + ' B';
const limited = rows => rows.slice(0, 5);
function startupRow(c) {
  const launches = (c.starts || []).join(', ') || 'none';
  return c.device + ' — ' + c.state + '. ' + c.provider + ' launch line(s) ' + launches +
    ', ' + (c.command || 'readiness check') + ' line ' + (c.wait ?? 'none') + '.';
}
function imageRow(c) {
  return c.path + ' — baseline ' + c.before.state + ', candidate ' + c.after.state + ' at ' + c.after.path + '.';
}
function growthRow(change) {
  return change.path + ' — ' + (change.delta >= 0 ? '+' : '−') + bytes(Math.abs(change.delta)) + '.';
}

function evidenceFor(result, question) {
  // Give an explicitly named device or path priority; preserve report order within each group.
  const isStartup = result.type === 'startup';
  const failed = c => isStartup ? c.state !== 'Ordered' : c.after.state !== 'Resolved';
  const mentions = c => (isStartup ? [c.device, c.provider] : [c.path])
    .some(name => name && question.includes(name));
  const order = [...result.checks].sort((a, b) =>
    Number(mentions(b)) - Number(mentions(a)) || Number(failed(b)) - Number(failed(a)));
  const rows = limited(order).map(isStartup ? startupRow : imageRow);
  if (isStartup) {
    const unmapped = (result.unmapped || []).map(w => w.command + ' on line ' + w.line + ' references undeclared ' + w.path + '.');
    if (result.unmapped?.length && order.every(c => !failed(c))) return limited(unmapped.concat(rows));
    return limited(rows.concat(unmapped));
  }
  return rows;
}

const startFixes = {
  'Provider missing': 'Check the provider mapping and ensure the expanded startup block launches the declared executable.',
  'Ambiguous provider': 'Inspect each launch of this executable and identify which instance creates the device.',
  'Readiness check missing': 'Review where the consumer needs the device and add an appropriate readiness barrier after the provider launch.',
  'Wait before launch': 'Inspect the ordering of the launch and its readiness wait. Preserve other startup dependencies.'
};

export function askOffline(question, result) {
  return answerIntent(predictIntent(question), question, result);
}

export function answerIntent(intent, question, result) {
  const reply = (answer, evidence = [], matched = true) => ({
    intent, answer, evidence, matched, model: model.name
  });
  if (!result || !['startup', 'image'].includes(result.type)) return reply('Run an analysis first so I can cite its findings.', [], false);
  if (intent === 'unknown') return reply('I can explain this verdict, suggest a repair, trace source evidence, compare image sizes, or describe what the checks cover.', [], false);
  const start = result.type === 'startup';
  const evidence = evidenceFor(result, question);
  const budget = () => result.scope + ' uses ' + bytes(result.after) + ' of ' + bytes(result.budget) +
    ' (' + bytes(Math.abs(result.budget - result.after)) + (result.after > result.budget ? ' over budget).' : ' headroom).');
  if (intent === 'scope') return reply(start
    ? 'This review checks declared devices, named provider launches and readiness commands in one expanded startup block. Confirm timing, physical availability and driver initialization on your target.'
    : 'This review compares paths, link resolution and logical file bytes in the supplied dumpifs listings. Packed image size, RAM use, runtime behavior and equal-size content changes need separate checks.');
  if (intent === 'size') {
    if (start) return reply('This run contains startup commands. Compare a baseline and candidate dumpifs listing in Image comparison to measure byte changes.');
    const changes = result.changes.filter(c => c.inScope && c.delta !== 0);
    const summary = changes.length ? 'The largest absolute changes inside that scope are listed first.' : 'No file changed logical size inside this scope.';
    return reply(budget() + ' Baseline ' + bytes(result.before) + '. ' + summary, limited(changes).map(growthRow));
  }
  if (intent === 'evidence') {
    const rows = start ? evidence : [budget(), ...evidence];
    return reply('The following observations come directly from the imported artifacts and policy.', rows);
  }
  if (intent === 'repair') {
    if (result.status === 'PASS') return reply('All declared checks passed. Keep the input artifacts and JSON evidence with the release and confirm behavior on the target.', evidence);
    if (start) {
      const named = result.checks.find(c => question.includes(c.device) && startFixes[c.state]);
      const first = named || result.checks.find(c => startFixes[c.state]);
      let answer = first ? first.device + '. ' + startFixes[first.state] : 'Check the undeclared readiness target and extend the provider mapping if it belongs to this release.';
      if (result.repair?.edits?.length) answer += ' The adjacent-swap preview was re-analyzed and returned ' + result.repair.status + '. Inspect the proposed edits before applying.';
      return reply(answer, evidence);
    }
    const actions = [];
    if (result.after > result.budget) actions.push('Review the largest in-scope payload changes and recover at least ' + bytes(result.after - result.budget) + ' under the current budget.');
    if (result.checks.some(c => c.after.state !== 'Resolved')) actions.push('Restore the unresolved required file or correct its link chain in the image recipe. Rebuild the image and compare a fresh listing.');
    return reply(actions.join(' '), limited([...evidence, ...result.changes.filter(c => c.inScope && c.delta > 0).map(growthRow)]));
  }
  if (start) {
    const failing = result.checks.filter(c => c.state !== 'Ordered').length;
    return reply('Startup verdict ' + result.status + '. ' + failing + ' of ' + result.checks.length +
      ' declared checks need attention. ' + (result.unmapped?.length || 0) + ' readiness command(s) lack a device mapping.', evidence);
  }
  const missing = result.checks.filter(c => c.after.state !== 'Resolved').length;
  return reply('Image verdict ' + result.status + '. ' + budget() + ' ' + missing +
    ' of ' + result.checks.length + ' required path(s) failed to resolve to a file.', evidence);
}
