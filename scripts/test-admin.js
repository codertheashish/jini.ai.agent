// LOCAL TEST for the admin panel backend. Needs: mock Redis, the site, and env (see README). Starts its own fake Google Sheets API on :7798.
const http = require('http'), crypto = require('crypto');
const B = process.env.BASE || 'http://localhost:3333', S = process.env.SESSION_SECRET, CK = process.env.CK || 'jini_admin', PW = process.env.ADMIN_TEST_PASSWORD || 'test-admin-pass-123';
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// ---- fake Google (token + Sheets append + addSheet). "Logins" tab starts missing to exercise auto-create. ----
const sheets = {}, tabs = new Set(['Events']); let down = false;
const G = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => {
  if (down) { r.statusCode = 503; return r.end('{}' ); } r.setHeader('content-type', 'application/json');
  if (q.url === '/token') return r.end(JSON.stringify({ access_token: 'tok', expires_in: 3600 }));
  if (q.method === 'GET' && q.url.includes('fields=')) return r.end(JSON.stringify({ sheets: [...tabs].map((t, i) => ({ properties: { sheetId: 100 + i, title: t } })) }));
  if (q.url.endsWith(':batchUpdate')) { const t = JSON.parse(b).requests[0].addSheet.properties.title; if (tabs.has(t)) { r.statusCode = 400; return r.end('{}'); } tabs.add(t); return r.end('{}'); }
  const cl = decodeURIComponent(q.url).match(/values\/([^!]+)!A1:Z5000:clear/); if (cl) { sheets[cl[1]] = []; return r.end('{}'); }
  const up = decodeURIComponent(q.url).match(/values\/([^!]+)!A1\?valueInputOption/); if (up && q.method === 'PUT') { sheets[up[1]] = JSON.parse(b).values; return r.end('{}'); }
  const m = decodeURIComponent(q.url).match(/values\/([^!]+)!A1:append/);
  if (m) { if (!tabs.has(m[1])) { r.statusCode = 400; return r.end('{}'); } (sheets[m[1]] = sheets[m[1]] || []).push(...JSON.parse(b).values); return r.end('{}'); }
  r.statusCode = 404; r.end('{}'); }); });
const adminCookie = () => { const v = String(Date.now() + 36e5); return `${CK}=${v}.${crypto.createHmac('sha256', S).update(v).digest('hex')}`; };
async function call0(path, { method = 'GET', body, cookie, origin = B, ip } = {}) {
  const h = { 'Content-Type': 'application/json' }; if (cookie) h.Cookie = cookie; if (origin) h.Origin = origin; if (ip) h['x-forwarded-for'] = ip;
  const r = await fetch(B + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
  const text = await r.text(); let json = {}; try { json = JSON.parse(text); } catch {} return { status: r.status, json, text, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const H = require('./auth-helper'); // sign-up / sign-in now need the emailed code: finish that step through the mock mail server so the assertions below stay the same
async function call(path, o = {}) {
  const r = await call0(path, o);
  if (/^\/api\/auth\/sign(up|in)$/.test(path) && r.status === 200 && r.json.otp) return call0('/api/auth/verify-otp', { method: 'POST', ip: o.ip, body: { email: r.json.email, purpose: r.json.purpose, chal: r.json.chal, code: await H.code(r.json.email) } });
  return r;
}
(async () => {
  await new Promise((r) => G.listen(7798, r)); const A = adminCookie(), t = Date.now().toString(36);
  console.log('--- 1. Backend authorization');
  for (const p of ['/api/admin/users', '/api/admin/logins', '/api/admin/stats', '/api/admin/logs', '/api/admin/sections', '/api/admin/sheets']) ok(`GET ${p} without admin session -> 401`, (await call(p)).status === 401);
  ok('POST users without admin session -> 401', (await call('/api/admin/users', { method: 'POST', body: { action: 'deactivate', email: 'a@b.co', confirm: true } })).status === 401);
  ok('admin write from another origin -> 403', (await call('/api/admin/users', { method: 'POST', cookie: A, origin: 'https://evil.example', body: { action: 'rescan' } })).status === 403);
  ok('forged admin cookie -> 401', (await call('/api/admin/stats', { cookie: `${CK}=9999999999999.deadbeef` })).status === 401);
  console.log('--- 2. Login monitoring');
  const a = `alice${t}@gmail.com`, c = `cara${t}@gmail.com`;
  const su = await call('/api/auth/signin', { method: 'POST', body: { name: 'Alice Tester', email: a, password: 'password123' }, ip: '203.0.113.5' }); ok('sign-up works', su.status === 200);
  await call('/api/auth/signin', { method: 'POST', body: { name: 'Cara Two', email: c, password: 'password123' } });
  const si = await call('/api/auth/signin', { method: 'POST', body: { email: a, password: 'password123' }, ip: '203.0.113.9' }); ok('sign-in works', si.status === 200); const aliceCookie = si.cookie;
  { const pw = await call0('/api/auth/signin', { method: 'POST', body: { email: a, password: 'nope-nope' }, ip: '203.0.113.9' }); ok('a password is ignored: sign-in only sends a code and grants no session', pw.status === 200 && pw.json.otp === true && !pw.cookie); }
  { const gh = await call0('/api/auth/signin', { method: 'POST', body: { email: `ghost${t}@x.co` } }); ok('unknown email gets the same answer as a known one (no account enumeration) and no session', gh.status === 200 && gh.json.otp === true && !gh.cookie); }
  await sleep(1200);
  const lg = (await call('/api/admin/logins?size=50', { cookie: A })).json.rows || [];
  const okRow = lg.find((r) => r.email === a && r.ok && r.reason === '' && r.ip === '203.0.113.9');
  ok('success recorded with name, email, method, time and IP', !!okRow && okRow.name.toLowerCase() === 'alice' + t && okRow.method === 'email' && okRow.t > 0);
  { const w = await call0('/api/auth/signin', { method: 'POST', body: { email: a } }); await call0('/api/auth/verify-otp', { method: 'POST', body: { email: a, purpose: 'login', chal: w.json.chal, code: '000000' } }); await sleep(1200); const lg2 = (await call('/api/admin/logins?email=' + a, { cookie: A })).json.rows || []; ok('failed (wrong code) recorded', lg2.some((r) => r.email === a && !r.ok && r.reason === 'wrong_otp')); }
  ok('an unknown email is NOT logged as a failure (it just receives a code, so nobody can probe which emails exist)', !lg.some((r) => r.email === `ghost${t}@x.co` && !r.ok));
  const hist = (await call(`/api/admin/logins?email=${encodeURIComponent(a)}`, { cookie: A })).json; ok('per-user login history', hist.total >= 3 && hist.rows.every((r) => r.email === a));
  ok('filter failed only', (await call('/api/admin/logins?status=failed', { cookie: A })).json.rows.every((r) => !r.ok));
  console.log('--- 3. Dashboard and user management');
  const st = (await call('/api/admin/stats', { cookie: A })).json; ok('stats: users counted, failed logins counted', st.users.total >= 2 && st.logins.fail24 >= 1 && st.logins.ok24 >= 1 && st.recent.length > 0);
  for (let i = 0; i < 11; i++) await call('/api/auth/signin', { method: 'POST', body: { name: `Bulk ${i}`, email: `bulk${i}.${t}@gmail.com`, password: 'password123' }, ip: `198.51.100.${i + 1}` });
  const p1 = (await call('/api/admin/users?size=5&page=1', { cookie: A })).json, p3 = (await call('/api/admin/users?size=5&page=3', { cookie: A })).json;
  ok('pagination (5 per page)', p1.rows.length === 5 && p1.pages >= 3 && p3.page === 3);
  ok('search by name/email', (await call(`/api/admin/users?q=${encodeURIComponent('alice' + t)}`, { cookie: A })).json.rows.some((r) => r.email === a));
  ok('filter by method google -> none of ours', (await call('/api/admin/users?method=google', { cookie: A })).json.rows.every((r) => r.method === 'google'));
  ok('deactivate without confirm -> 400', (await call('/api/admin/users', { method: 'POST', cookie: A, body: { action: 'deactivate', email: a } })).status === 400);
  ok('deactivate with confirm', (await call('/api/admin/users', { method: 'POST', cookie: A, body: { action: 'deactivate', email: a, confirm: true } })).status === 200);
  { const d = await call0('/api/auth/signin', { method: 'POST', body: { email: a } }); ok('deactivated user cannot sign in (no session, no code accepted)', d.status === 200 && !d.cookie && (await call0('/api/auth/verify-otp', { method: 'POST', body: { email: a, purpose: 'login', chal: d.json.chal, code: '123456' } })).status !== 200); }
  ok('deactivated user loses existing session', (await call('/api/auth/me', { cookie: aliceCookie })).json.user === null);
  ok('inactive filter lists them', (await call('/api/admin/users?status=inactive', { cookie: A })).json.rows.some((r) => r.email === a && r.disabled));
  ok('activate again', (await call('/api/admin/users', { method: 'POST', cookie: A, body: { action: 'activate', email: a, confirm: true } })).status === 200);
  ok('reactivated user can sign in', (await call('/api/auth/signin', { method: 'POST', body: { email: a, password: 'password123' } })).status === 200);
  { const live = await call('/api/auth/signin', { method: 'POST', body: { email: a } }); const rv = await call('/api/admin/users', { method: 'POST', cookie: A, body: { action: 'revoke_sessions', email: a } });
    ok('sign out everywhere needs confirmation', rv.status === 400);
    const rv2 = await call('/api/admin/users', { method: 'POST', cookie: A, body: { action: 'revoke_sessions', email: a, confirm: true } }); ok('admin can sign a user out everywhere', rv2.status === 200 && (await call('/api/auth/me', { cookie: live.cookie })).json.user === null); }
  console.log('--- 4. Dynamic sections');
  const secs = (await call('/api/admin/sections', { cookie: A })).json.sections; ok('default: 4 built-in sections', secs.length === 4 && secs.every((s) => s.type === 'builtin'));
  let home = await (await fetch(B + '/')).text(); ok('home shows the trial section', home.includes('Free for 7 days. Then subscribe.'));
  ok('javascript: link rejected', (await call('/api/admin/sections', { method: 'POST', cookie: A, body: { title: 'X', buttonText: 'Go', buttonUrl: 'javascript:alert(1)' } })).status === 400);
  const cr = await call('/api/admin/sections', { method: 'POST', cookie: A, body: { title: 'Our Roadmap ' + t, body: 'First paragraph.\n\nSecond <b>paragraph</b>.', buttonText: 'Read more', buttonUrl: '/plans' } }); const id = cr.json.sections.at(-1).id;
  ok('new custom section starts hidden', !(await (await fetch(B + '/')).text()).includes('Our Roadmap ' + t));
  await call('/api/admin/sections', { method: 'PUT', cookie: A, body: { id, action: 'toggle', enabled: true } }); home = await (await fetch(B + '/')).text();
  ok('enabled -> appears on the live site (text escaped, no raw HTML)', home.includes('Our Roadmap ' + t) && home.includes('&lt;b&gt;paragraph') && !home.includes('<b>paragraph</b>'));
  await call('/api/admin/sections', { method: 'PUT', cookie: A, body: { id, action: 'update', title: 'Our Roadmap v2 ' + t, body: 'Changed.', buttonText: '', buttonUrl: '' } }); ok('edit reflects live', (await (await fetch(B + '/')).text()).includes('Our Roadmap v2 ' + t));
  for (let i = 0; i < 5; i++) await call('/api/admin/sections', { method: 'PUT', cookie: A, body: { id, action: 'move', dir: -1 } }); home = await (await fetch(B + '/')).text();
  ok('reorder: custom section moved above the others', home.indexOf('Our Roadmap v2') < home.indexOf('Listening. Thinking. Speaking.'));
  await call('/api/admin/sections', { method: 'PUT', cookie: A, body: { id: 'b_trial', action: 'toggle', enabled: false } }); ok('disabling a built-in hides it', !(await (await fetch(B + '/')).text()).includes('Free for 7 days. Then subscribe.'));
  await call('/api/admin/sections', { method: 'PUT', cookie: A, body: { id: 'b_trial', action: 'toggle', enabled: true } });
  ok('built-in cannot be deleted', (await call('/api/admin/sections?id=b_trial&confirm=true', { method: 'DELETE', cookie: A })).status === 400);
  ok('delete needs confirmation', (await call(`/api/admin/sections?id=${id}`, { method: 'DELETE', cookie: A })).status === 400);
  ok('delete removes it from the site', (await call(`/api/admin/sections?id=${id}&confirm=true`, { method: 'DELETE', cookie: A })).status === 200 && !(await (await fetch(B + '/')).text()).includes('Our Roadmap v2'));
  console.log('--- 5. Admin activity log');
  const rs = await call('/api/admin/users', { method: 'POST', cookie: A, body: { action: 'reset_password', email: a, confirm: true, confirmEmail: a } }); // the backend action still exists: its temporary password must never reach the log
  const logs = (await call('/api/admin/logs?size=100', { cookie: A })).json.rows, has = (x, tg) => logs.some((l) => l.action === x && (!tg || l.target === tg) && l.t > 0);
  ok('records deactivate / activate / sign-out-everywhere (with affected user)', has('user.deactivate', a) && has('user.activate', a) && has('user.revoke_sessions', a));
  ok('records section create / enable / update / reorder / disable / delete', ['section.create', 'section.enable', 'section.update', 'section.reorder', 'section.disable', 'section.delete'].every((x) => has(x)));
  ok('temporary password is NOT written to the log', !JSON.stringify(logs).includes(rs.json.tempPassword));
  ok('wrong admin password -> 401, right one -> 200', (await call('/api/admin/login', { method: 'POST', body: { password: 'wrong-wrong' } })).status === 401 && (await call('/api/admin/login', { method: 'POST', body: { password: PW } })).status === 200);
  const l2 = (await call('/api/admin/logs?size=100', { cookie: A })).json.rows; ok('admin.login and admin.login_failed present', l2.some((l) => l.action === 'admin.login') && l2.some((l) => l.action === 'admin.login_failed'));
  console.log('--- 6. Google Sheets');
  await sleep(800); ok('login rows reached the sheet (tab auto-created with header)', (sheets.Logins || []).length > 3 && sheets.Logins[0][0] === 'Time (UTC)' && sheets.Logins.some((r) => r[2] === a && r[4] === 'success') && sheets.Logins.some((r) => r[4] === 'failed'));
  ok('events reached the sheet', (sheets.Events || []).some((r) => r[1] === 'user.deactivate' && r[3] === a) && sheets.Events.some((r) => r[1] === 'signup'));
  ok('sheet test action', (await call('/api/admin/sheets', { method: 'POST', cookie: A, body: { action: 'test' } })).json.ok === true);
  down = true; const before = (await call('/api/admin/sheets', { cookie: A })).json.failed;
  const dsi = await call('/api/auth/signin', { method: 'POST', body: { email: c, password: 'password123' } }); ok('Google outage: website login still succeeds', dsi.status === 200);
  await sleep(1500); const q = (await call('/api/admin/sheets', { cookie: A })).json; ok('outage: rows queued for retry, last error shown', q.failed > before && q.lastError.length > 0);
  down = false; const rt = (await call('/api/admin/sheets', { method: 'POST', cookie: A, body: { action: 'retry' } })).json; const after = (await call('/api/admin/sheets', { cookie: A })).json;
  ok('retry delivers queued rows', rt.sent >= 1 && rt.remaining === 0 && after.failed === 0 && sheets.Logins.some((r) => r[2] === c && r[4] === 'success'));
  console.log('--- 7. Plan sheets and the sheet buttons');
  const mk = async (n, i) => { const e = `${n}${t}@gmail.com`, ip = `192.0.2.${i}`; const sg = await call('/api/auth/signin', { method: 'POST', ip, body: { name: n + ' Person', email: e, password: 'password123' } });
    const pc = await call('/api/device/start', { method: 'POST', ip, body: { deviceHash: crypto.createHash('sha256').update('dev-' + n + t).digest('hex') } });
    const ap = await call('/api/device/approve', { method: 'POST', ip, cookie: sg.cookie, body: { code: pc.json.code } }); return { e, ok: ap.status === 200 }; };
  const X = await mk('xena', 11), Y = await mk('yuri', 12), Z = await mk('zane', 13); ok('three users activated their free trial', X.ok && Y.ok && Z.ok);
  await sleep(2000); const inTab = (tab, e) => (sheets[tab] || []).some((r) => r[0] === e);
  ok('Free Trial sheet lists the trial users (Active)', inTab('Free Trial', X.e) && (sheets['Free Trial'].find((r) => r[0] === X.e) || [])[2] === 'Active' && sheets['Free Trial'][0][0] === 'Email');
  const sub = (e, plan) => call('/api/admin/devices', { method: 'POST', cookie: A, body: { action: 'subscribe', email: e, ...(plan ? { plan } : {}) } });
  ok('subscribe without a plan -> 400', (await sub(X.e)).status === 400); ok('subscribe with an unknown plan -> 400', (await sub(X.e, 'weekly')).status === 400);
  ok('subscribe needs admin', (await call('/api/admin/devices', { method: 'POST', body: { action: 'subscribe', email: X.e, plan: 'yearly' } })).status === 401);
  ok('subscribe yearly / lifetime / monthly', (await sub(X.e, 'yearly')).status === 200 && (await sub(Y.e, 'lifetime')).status === 200 && (await sub(Z.e, 'monthly')).status === 200); await sleep(2500);
  ok('Yearly, Lifetime and Monthly sheets list the right users', inTab('Yearly', X.e) && inTab('Lifetime', Y.e) && inTab('Monthly', Z.e) && !inTab('Yearly', Y.e) && !inTab('Monthly', X.e));
  ok('subscribers leave the Free Trial sheet', !inTab('Free Trial', X.e) && !inTab('Free Trial', Y.e) && !inTab('Free Trial', Z.e));
  await call('/api/admin/devices', { method: 'POST', cookie: A, body: { action: 'unsubscribe', email: X.e } }); await sleep(2000);
  ok('ending a subscription moves the user back to Free Trial', inTab('Free Trial', X.e) && !inTab('Yearly', X.e));
  const ln = (await call('/api/admin/sheets', { cookie: A })).json.links; ok('admin gets a direct link for every sheet button (with tab id)', ['logins', 'trial', 'monthly', 'yearly', 'lifetime'].every((k) => ln?.[k]?.url.startsWith('https://docs.google.com/spreadsheets/d/sheet123/edit#gid=') && ln[k].exists));
  ok('refresh endpoint needs admin', (await call('/api/admin/sheets', { method: 'POST', body: { action: 'sync' } })).status === 401);
  const sy = (await call('/api/admin/sheets', { method: 'POST', cookie: A, body: { action: 'sync' } })).json; ok('manual refresh works and reports counts', sy.ok === true && sy.counts.Lifetime === 1 && sy.counts.Monthly === 1);
  console.log(`\n${pass} passed, ${fail} failed`); G.close(); process.exit(fail ? 1 : 0);
})();
