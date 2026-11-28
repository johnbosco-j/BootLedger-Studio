const month = 30 * 86400;
const matchReceipt = /^\/api\/receipts\/([a-f0-9]{32})$/;
const json = (data, status = 200) => Response.json(data, {status, headers: {'cache-control':'no-store','x-content-type-options':'nosniff'}});
export async function api(request, db) {
  const url = new URL(request.url);
  const now = Math.floor(Date.now() / 1000);
  try {
    if (url.pathname === '/api/health' && request.method === 'GET') {
      await db.prepare('SELECT id FROM release_receipts LIMIT 1').first();
      return json({service:'BootLedger Studio',database:'ready',schema:1});
    }
    const lookup = url.pathname.match(matchReceipt);
    if (lookup && request.method === 'GET') {
      const row = await db.prepare('SELECT id,created,mode,verdict,checks,issues,fingerprint FROM release_receipts WHERE id=? AND created>?').bind(lookup[1],now-month).first();
      return row ? json(row) : json({error:'Receipt expired or unavailable.'},404);
    }
    if (url.pathname !== '/api/receipts') return json({error:'Unknown endpoint.'},404);
    if (request.method !== 'POST') return json({error:'Use POST to save a receipt.'},405);
    if (!request.headers.get('content-type')?.startsWith('application/json')) return json({error:'JSON required.'},415);
    if (request.headers.get('origin') && request.headers.get('origin') !== url.origin) return json({error:'Origin mismatch.'},403);
    if (Number(request.headers.get('content-length'))>1024) return json({error:'Receipt exceeds 1 KiB.'},413);
    const reader=request.body?.getReader();
    if (!reader) return json({error:'Receipt body required.'},400);
    const chunks=[]; let size=0;
    for (;;) {
      const {done,value}=await reader.read(); if(done) break;
      size+=value.byteLength;
      if(size>1024){await reader.cancel();return json({error:'Receipt exceeds 1 KiB.'},413)}
      chunks.push(value);
    }
    let item;
    try {item=JSON.parse(await new Blob(chunks).text())} catch {return json({error:'Invalid JSON.'},400)}
    const expected=['checks','fingerprint','issues','mode','verdict'];
    if (!item || typeof item!=='object' || Object.keys(item).sort().join()!==expected.join()) return json({error:'Supply only the five receipt fields.'},400);
    const {mode,verdict,checks,issues,fingerprint}=item;
    if (!['startup','image'].includes(mode)||!['HOLD','PASS','REVIEW'].includes(verdict)||!Number.isInteger(checks)||!Number.isInteger(issues)||checks<1||checks>50000||issues<0||issues>checks||typeof fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(fingerprint) || (verdict==='PASS')!==(issues===0)) return json({error:'Invalid analysis summary.'},400);
    const id=crypto.randomUUID().replaceAll('-','');
    const [,write]=await db.batch([
      db.prepare('DELETE FROM release_receipts WHERE created<=?').bind(now-month),
      db.prepare('INSERT INTO release_receipts SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM release_receipts WHERE created>?)<600').bind(id,now,mode,verdict,checks,issues,fingerprint,now-3600)
    ]);
    return write.meta.changes===1 ? json({id,created:now},201) : json({error:'Hourly sharing capacity reached. You can still export JSON.'},429);
  } catch {return json({error:'Database temporarily unavailable. Local analysis and JSON export remain available.'},503)}
}
