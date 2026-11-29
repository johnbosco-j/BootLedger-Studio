const find = id => document.getElementById(id);
async function readReceipt() {
  const id = new URL(location.href).searchParams.get('receipt');
  try {
    if (!/^[a-f0-9]{32}$/.test(id || '')) throw Error('The link contains an invalid receipt identifier.');
    const response = await fetch('/api/receipts/' + id);
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'The receipt could not be retrieved.');
    find('decision').textContent = data.verdict + ' · ' + (data.mode === 'image' ? 'Image comparison' : 'Startup sequence');
    find('decision').className = {PASS:'ok', HOLD:'fail', REVIEW:'warn'}[data.verdict];
    find('context').textContent = 'Shared on ' + new Date(data.created * 1000).toLocaleString();
    for (const [value, name] of [[data.checks,'Checks'],[data.issues,'Issues']]) {
      const metric = document.createElement('div');
      const count = document.createElement('strong');
      const label = document.createElement('small');
      count.textContent = String(value);
      label.textContent = name;
      metric.append(count, label);
      find('metrics').append(metric);
    }
    find('fingerprint').textContent = data.fingerprint;
    find('expires').textContent = 'This author-shared receipt expires on ' + new Date((data.created + 30 * 86400) * 1000).toLocaleDateString() + '.';
    find('facts').hidden = false;
  } catch (error) {
    find('decision').textContent = 'Receipt unavailable';
    find('context').textContent = error.message;
  }
}
readReceipt();
