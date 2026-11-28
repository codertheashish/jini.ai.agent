// Integration test for the trial/device rules. Needs: mock redis (7799) and the site running (BASE) with the SAME SESSION_SECRET.
const crypto = require('crypto'), fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:3333', MOCK = process.env.MOCK || 'http://127.0.0.1:7799', SEC = process.env.SESSION_SECRET;
if (!SEC || SEC.length < 32) { console.error('Set SESSION_SECRET (32+ chars), same as the server.'); process.exit(1); }
const hm = (s, m) => crypto.createHmac('sha256', SEC).update(m).digest('hex');
const userCookie = (email) => { const p = Buffer.from(JSON.stringify({ e: email, n: email.split('@')[0], x: Date.now() + 36e5 })).toString('base64url'); return 'jini_user=' + p + '.' + hm(SEC, 'u:' + p); };
const adminName = (fs.readFileSync(__dirname + '/../lib/auth.js', 'utf8').match(/COOKIE = '([^']+)'/) || [])[1];
const adminCookie = () => { const v = String(Date.now() + 36e5); return adminName + '=' + v + '.' + hm(SEC, v); };
const sha = (s) => crypto.createHash('sha256').update('jini-device-v1:' + s).digest('hex');
const post = (path, body, cookie) => fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE, ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) }).then(async (r) => ({ s: r.status, j: await r.json().catch(() => ({})) }));
const redis = (a) => fetch(MOCK, { method: 'POST', body: JSON.stringify(a) }).then((r) => r.json()).then((j) => j.result);
async function pair(dev) { const r = await post('/api/device/start', { deviceHash: sha(dev) }); return { token: r.j.deviceToken, code: r.j.code }; }
async function login(email, dev) { const p = await pair(dev); const r = await post('/api/device/approve', { code: p.code }, userCookie(email)); return { ...r, token: p.token }; }
const status = (token) => fetch(BASE + '/api/device/status', { headers: { Authorization: 'Bearer ' + token } }).then(async (r) => ({ s: r.status, j: await r.json() }));
let pass = 0, fail = 0; const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  -> ' + JSON.stringify(x))); };
(async () => {
  const run = Date.now().toString(36), A = `a${run}@gmail.com`, B = `b${run}@gmail.com`, D1 = 'pc-1-' + run, D2 = 'pc-2-' + run;
  let r = await login(A, D1); ok('1. New account on new device gets a 7-day trial', r.s === 200 && r.j.trial.state === 'trial_active' && r.j.trial.daysLeft === 7, r); const start = r.j.trial.trialStart, tokA = r.token;
  r = await login(A, D1); ok('2. Same account, same device: trial restored (same start time)', r.s === 200 && r.j.trial.trialStart === start, r);
  ok('5. Logout/login (re-pair) does not change status', (await status(r.token)).j.daysLeft === 7);
  r = await login(B, D1); ok('3. Different account, same device: NO second trial', r.s === 200 && r.j.trial.state === 'no_trial', r);
  const s2 = await status(tokA); ok('3b. Device status now reports no trial for that account', s2.j.state === 'no_trial' && s2.j.allowed === false, s2);
  r = await login(A, D1); ok('4. Reinstall (same machine id, new pairing): still same trial', r.j.trial.trialStart === start, r);
  const acct = JSON.parse(await redis(['GET', 'acct:' + A])); acct.expiry = Date.now() - 1000; await redis(['SET', 'acct:' + A, JSON.stringify(acct)]);
  const s3 = await status(tokA); ok('6. Trial expired (test DB time-shift): premium blocked', s3.j.state === 'trial_expired' && s3.j.allowed === false, s3);
  r = await login(A, D2); ok('7. Account already active on another device: refused', r.s === 409, r);
  const rel = await post('/api/admin/devices', { action: 'release', email: A }, adminCookie()); ok('7b. Admin releases the device binding', rel.s === 200, rel);
  r = await login(A, D2); ok('7c. After transfer the SAME (expired) trial continues, no reset', r.s === 200 && r.j.trial.state === 'trial_expired' && r.j.trial.trialStart === start, r);
  r = await login(B, D1); ok('7d. Old device cannot start a new trial for another account', r.j.trial.state === 'no_trial', r);
  const noAdmin = await post('/api/admin/devices', { action: 'reset', email: A }); ok('8. Admin endpoints reject anonymous callers', noAdmin.s === 401, noAdmin);
  const forged = await status('x.y'); ok('9. Forged device token rejected', forged.s === 401, forged);
  const D3 = 'pc-3-' + run, emails = [1, 2, 3, 4, 5].map((i) => `r${i}${run}@gmail.com`), res = await Promise.all(emails.map((e) => login(e, D3)));
  ok('10. Race: 5 accounts activating one device at once -> at most one trial', res.filter((x) => x.j.trial && x.j.trial.state === 'trial_active').length <= 1, res.map((x) => x.s + ':' + (x.j.trial && x.j.trial.state)));
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
