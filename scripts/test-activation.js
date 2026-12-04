// Hidden automatic desktop activation, end to end. This test plays the part of the desktop app: it reads the token out of the downloaded
// installer bytes (the user never sees it) and calls /api/device/auto-activate. Needs mock redis, mock mail, mock installer, LEGACY_MANUAL_ACTIVATION=0.
const crypto = require('crypto'); const H = require('./auth-helper');
const B = process.env.BASE || 'http://localhost:3333', S = process.env.SESSION_SECRET, MOCK = 'http://127.0.0.1:7799', INST = 'http://127.0.0.1:7795';
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };
const A = (() => { const v = String(Date.now() + 36e5); return 'jini_admin=' + v + '.' + crypto.createHmac('sha256', S).update(v).digest('hex'); })();
const redis = (a) => fetch(MOCK, { method: 'POST', body: JSON.stringify(a) }).then((r) => r.json()).then((j) => j.result);
const hmac = (t) => crypto.createHmac('sha256', S).update('dltok:' + t).digest('hex'), dev = (s) => crypto.createHash('sha256').update('jini-device-v1:' + s).digest('hex');
const SLOT_PREFIX = Buffer.from('@@JINI_ACTIVATION_SLOT_V1:'), SLOT_LEN = 26 + 64 + 2;
async function api(p, { method = 'GET', body, cookie, ip, origin = B } = {}) { const h = { 'Content-Type': 'application/json' }; if (cookie) h.Cookie = cookie; if (ip) h['x-forwarded-for'] = ip; if (origin) h.Origin = origin; const r = await fetch(B + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, json: j }; }
const adm = (p, o = {}) => api(p, { cookie: A, ...o });
// what the desktop app does: find the slot in its own installer file and read the token out of it
const tokenFrom = (buf) => { const i = buf.indexOf(SLOT_PREFIX); if (i < 0) return null; const v = buf.subarray(i + 26, i + 26 + 64).toString().replace(/[.#]+$/, ''); return v.includes('#') ? null : v; };
// Downloads now need a plan choice first: ask the server for a short-lived link (free trial), then open that link.
const authorize = (cookie, os = 'windows', plan = 'trial') => fetch(B + '/api/download/authorize', { method: 'POST', headers: { Cookie: cookie, Origin: B, 'Content-Type': 'application/json' }, body: JSON.stringify({ os, plan }) });
const download = async (cookie, os = 'windows', extra = {}) => { const a = await authorize(cookie, os); if (!a.ok) return { r: { status: a.status, headers: a.headers }, buf: Buffer.alloc(0), token: null }; const { url } = await a.json(); const r = await fetch(B + url, { headers: { Cookie: cookie, ...extra }, redirect: 'manual' }); const buf = Buffer.from(await r.arrayBuffer()); return { r, buf, token: tokenFrom(buf) }; };
const activate = (token, devSeed, ip = '198.51.100.7', extra = {}) => api('/api/device/auto-activate', { method: 'POST', ip, body: { token, deviceHash: dev(devSeed), deviceName: 'DESKTOP-TEST', os: 'Windows 11', appVersion: '1.0.0', ...extra } });
const status = (tok) => fetch(B + '/api/device/status', { headers: { Authorization: 'Bearer ' + tok } }).then((r) => r.json());
const mkuser = async (t) => { const e = `act${t}${Date.now().toString(36)}@gmail.com`; return { e, c: await H.signup(B, { name: 'Act ' + t, email: e, password: 'password123' }) }; };
(async () => {
  await redis(['SET', 'cms:content:pub', JSON.stringify({ text: {}, nav: null, footer: null, pages: {}, announcement: null, downloads: { windows: INST + '/JINI-Setup.exe', macos: '' } })]);
  const orig = Buffer.from(await (await fetch(INST + '/JINI-Setup.exe')).arrayBuffer());
  console.log('--- 1. Download rules');
  const anon = await fetch(B + '/api/download/windows', { redirect: 'manual' }); ok('not signed in: download redirects to login (no file, no token)', anon.status >= 300 && anon.status < 400 && (anon.headers.get('location') || '').includes('/login'));
  const U1 = await mkuser('one'); ok('unknown platform -> 404', (await fetch(B + '/api/download/linux', { headers: { Cookie: U1.c } })).status === 404);
  ok('cross-site request cannot trigger a download (403)', (await fetch(B + '/api/download/windows', { headers: { Cookie: U1.c, 'Sec-Fetch-Site': 'cross-site' } })).status === 403);
  ok('platform without an installer URL says "being prepared" (404)', (await authorize(U1.c, 'macos')).status === 404);
  ok('no activation exists before the first download, so no trial yet', !(await redis(['GET', 'acct:' + U1.e])) && (await api('/api/trial', { cookie: U1.c })).json.trial.state === 'not_activated');
  const d1 = await download(U1.c);
  ok('download streams the real installer (same size, attachment, never cached)', d1.r.status === 200 && d1.buf.length === orig.length && /attachment/.test(d1.r.headers.get('content-disposition')) && d1.r.headers.get('cache-control') === 'no-store');
  ok('a unique 256-bit token was written into the activation slot (even across a chunk boundary)', !!d1.token && d1.token.length === 43);
  let diff = 0, first = -1, last = -1; for (let i = 0; i < orig.length; i++) if (orig[i] !== d1.buf[i]) { diff++; if (first < 0) first = i; last = i; }
  ok('ONLY the 92-byte slot changed; the rest of the installer is byte-identical', diff > 0 && first >= 100950 && last < 100950 + SLOT_LEN);
  const d1b = await download(U1.c); ok('every download gets a different token', d1b.token && d1b.token !== d1.token);
  console.log('--- 2. The token is never exposed');
  const hdrs = JSON.stringify([...d1.r.headers.entries()]); ok('token is not in any response header', !hdrs.includes(d1.token));
  const al = await adm('/api/admin/activations'); ok('admin API never returns tokens or hashes', !JSON.stringify(al.json).includes(d1.token) && !JSON.stringify(al.json).includes(hmac(d1.token)));
  let rec = null; for (const r of al.json.rows.filter((x) => x.email === U1.e)) { const x = JSON.parse(await redis(['GET', 'dl:' + r.id])); if (x.th === hmac(d1.token)) rec = x; } ok('database holds only the HMAC hash, never the token', !!rec && !JSON.stringify(rec).includes(d1.token) && rec.th === hmac(d1.token) && !(await redis(['GET', 'dltok:' + d1.token])) && (await redis(['GET', 'dltok:' + rec.th])) === rec.id);
  console.log('--- 3. Input validation, tampering and brute force');
  ok('malformed token -> 400', (await activate('short', 'x')).status === 400);
  ok('malformed device hash -> 400', (await api('/api/device/auto-activate', { method: 'POST', body: { token: d1.token, deviceHash: 'nope' } })).status === 400);
  const tam = d1.token.slice(0, -1) + (d1.token.endsWith('A') ? 'B' : 'A'); ok('a tampered token is rejected (401)', (await activate(tam, 'x')).status === 401);
  ok('a random well-formed token is rejected (401)', (await activate(crypto.randomBytes(32).toString('base64url'), 'x')).status === 401);
  ok('failed attempts did not consume the real token', (await redis(['GET', 'dltok:' + rec.th])) === rec.id);
  console.log('--- 4. First launch: automatic activation');
  const a1 = await activate(d1.token, 'pc-one'); ok('first launch activates the account automatically', a1.status === 200 && !!a1.json.deviceToken && a1.json.trial.state === 'trial_active' && a1.json.trial.daysLeft === 7);
  ok('the 7-day trial starts only now, at activation', JSON.parse(await redis(['GET', 'acct:' + U1.e])).start > rec.at);
  ok('the token cannot be used a second time', (await activate(d1.token, 'pc-one')).status === 401);
  ok('the returned device token works with the existing status API', (await status(a1.json.deviceToken)).allowed === true);
  ok('website shows the trial as active', (await api('/api/trial', { cookie: U1.c })).json.trial.state === 'trial_active');
  console.log('--- 5. One device per account');
  const a2 = await activate(d1b.token, 'pc-two'); ok('same account on a second computer is refused (409)', a2.status === 409 && a2.json.code === 'ACCOUNT_ON_OTHER_DEVICE');
  const d1c = await download(U1.c); const a3 = await activate(d1c.token, 'pc-one'); ok('re-installing on the SAME computer restores the account (no new trial)', a3.status === 200 && /restored/i.test(a3.json.message));
  const U2 = await mkuser('two'); const d2 = await download(U2.c); const a4 = await activate(d2.token, 'pc-one'); ok('a computer that already used its trial links the account but starts NO new trial (existing rule kept)', a4.status === 200 && a4.json.trial.state === 'no_trial' && /already used/i.test(a4.json.message));
  ok('that token is spent and cannot be reused on another computer', (await activate(d2.token, 'pc-three')).status === 401);
  console.log('--- 6. Expiry, revoke, deactivated accounts');
  const U6 = await mkuser('six'); // U2's computer already used its trial, so the server now (correctly) refuses it another free-trial download
  const d3 = await download(U6.c), id3 = (await adm('/api/admin/activations?q=' + U6.e)).json.rows.find((r) => r.status === 'issued').id;
  const r3 = JSON.parse(await redis(['GET', 'dl:' + id3])); r3.exp = Date.now() - 1000; await redis(['SET', 'dl:' + id3, JSON.stringify(r3)]); const ex = await activate(d3.token, 'pc-two-b'); ok('an expired token is rejected', ex.status === 401 && ex.json.code === 'EXPIRED');
  const d4 = await download(U6.c), id4 = (await adm('/api/admin/activations?q=' + U6.e)).json.rows.find((r) => r.status === 'issued').id;
  ok('revoke needs admin', (await api('/api/admin/activations', { method: 'POST', body: { action: 'revoke', id: id4, confirm: true } })).status === 401);
  ok('admin can revoke a token', (await adm('/api/admin/activations', { method: 'POST', body: { action: 'revoke', id: id4, confirm: true } })).status === 200 && (await activate(d4.token, 'pc-two-b')).status === 401);
  const U3 = await mkuser('three'); const d5 = await download(U3.c); await adm('/api/admin/users', { method: 'POST', body: { action: 'deactivate', email: U3.e, confirm: true } });
  const dis = await activate(d5.token, 'pc-three-c'); ok('a deactivated account cannot activate', dis.status === 403 && dis.json.code === 'DISABLED');
  const dd = await fetch(B + '/api/download/windows', { headers: { Cookie: U3.c }, redirect: 'manual' }); ok('a deactivated account cannot download (signed out, sent to login)', dd.status >= 300 && dd.status < 400 && (dd.headers.get('location') || '').includes('/login'));
  console.log('--- 7. Concurrency and limits');
  const U4 = await mkuser('four'), d6 = await download(U4.c); const [x, y, z] = await Promise.all([activate(d6.token, 'pc-four'), activate(d6.token, 'pc-four'), activate(d6.token, 'pc-four')]);
  ok('three simultaneous uses of one token: exactly one succeeds', [x, y, z].filter((r) => r.status === 200).length === 1);
  for (let i = 0; i < 6; i++) await download(U4.c); const rows4 = (await adm('/api/admin/activations?q=' + U4.e)).json.rows; ok('at most 5 unused tokens stay valid per account (older ones are replaced)', rows4.filter((r) => r.status === 'issued').length <= 5 && rows4.some((r) => r.status === 'superseded'));
  let limited = false; for (let i = 0; i < 25 && !limited; i++) { const r = await activate(crypto.randomBytes(32).toString('base64url'), 'brute', '203.0.113.99'); if (r.status === 429) limited = true; } ok('guessing tokens from one address is rate limited (429)', limited);
  console.log('--- 8. Installer problems');
  await redis(['SET', 'cms:content:pub', JSON.stringify({ text: {}, nav: null, footer: null, pages: {}, announcement: null, downloads: { windows: INST + '/plain.exe', macos: '' } })]); await new Promise((r) => setTimeout(r, 4500));
  const U5 = await mkuser('five'); const dp = await download(U5.c); ok('an installer without the slot still downloads, and is flagged for the admin', dp.r.status === 200 && dp.token === null && (await adm('/api/admin/activations')).json.counts.unstamped >= 1);
  await redis(['SET', 'cms:content:pub', JSON.stringify({ text: {}, nav: null, footer: null, pages: {}, announcement: null, downloads: { windows: 'http://127.0.0.1:1/x.exe', macos: '' } })]); await new Promise((r) => setTimeout(r, 4500));
  const before = (await adm('/api/admin/activations')).json.rows.length; const bad = (await download(U5.c)).r; ok('unreachable installer -> 502 and no orphan token is created', bad.status === 502 && (await adm('/api/admin/activations')).json.rows.length === before);
  console.log('--- 9. Admin history and manual-code switch');
  ok('admin list requires admin', (await api('/api/admin/activations')).status === 401);
  const act = (await adm('/api/admin/activations')).json.rows.find((r) => r.email === U1.e && r.status === 'activated' && r.outcome === 'trial_started'); ok('admin sees device details and network for an activation', !!act && act.device.name === 'DESKTOP-TEST' && act.device.os === 'Windows 11' && act.device.appVersion === '1.0.0' && !!act.activationIp && act.outcome === 'trial_started');
  ok('manual 8-character code is OFF by default', (await api('/api/activation/mode')).json.manual === false);
  const st = await api('/api/device/start', { method: 'POST', body: { deviceHash: dev('legacy-pc') } }); ok('device/start still works for existing apps', st.status === 200 && !!st.json.code);
  ok('the old approve endpoint is refused while manual codes are OFF (403)', (await api('/api/device/approve', { method: 'POST', cookie: U5.c, body: { code: st.json.code } })).status === 403);
  await adm('/api/admin/activations', { method: 'POST', body: { action: 'set_manual', on: true, confirm: true } }); ok('admin can switch the old manual flow back on for a transition', (await api('/api/activation/mode')).json.manual === true && (await api('/api/device/approve', { method: 'POST', cookie: U5.c, body: { code: st.json.code } })).status === 200);
  await adm('/api/admin/activations', { method: 'POST', body: { action: 'set_manual', on: false, confirm: true } });
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
