// Integration test for persistent, revocable login sessions. Needs mock redis (7799) and the site (BASE) with the same SESSION_SECRET.
const crypto = require('crypto');
const B = process.env.BASE || 'http://localhost:3333', MOCK = process.env.MOCK || 'http://127.0.0.1:7799', S = process.env.SESSION_SECRET;
const hm = (m) => crypto.createHmac('sha256', S).update(m).digest('hex');
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };
const redis = (a) => fetch(MOCK, { method: 'POST', body: JSON.stringify(a) }).then((r) => r.json()).then((j) => j.result);
const adminCookie = () => { const v = String(Date.now() + 36e5); return 'jini_admin=' + v + '.' + hm(v); };
async function call0(path, { method = 'GET', body, cookie } = {}) {
  const h = { 'Content-Type': 'application/json', Origin: B }; if (cookie) h.Cookie = cookie;
  const r = await fetch(B + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const raw = r.headers.get('set-cookie') || ''; let json = {}; try { json = await r.json(); } catch {}
  return { status: r.status, json, raw, cookie: raw.split(';')[0] };
}
const H = require('./auth-helper'); // the old sign-up/sign-in calls are mapped onto the REAL /register and /password-login endpoints
async function call(path, o = {}) {
  if (/^\/api\/auth\/sign(up|in)$/.test(path)) {
    const b = o.body || {}, pw = b.password === 'password123' ? H.PW : b.password; // test passwords are made strong enough for the real sign-up rule
    if (b.name) await call0('/api/auth/register', { method: 'POST', ip: o.ip, body: { name: b.name.replace(/[0-9]+/g, 'x'), email: b.email, password: pw } });
    return call0('/api/auth/password-login', { method: 'POST', ip: o.ip, body: { email: b.email, password: pw } });
  }
  return call0(path, o);
}
const me = async (c) => (await call('/api/auth/me', { cookie: c })).json.user;
(async () => {
  const t = Date.now().toString(36), e = `sess${t}@gmail.com`, A = adminCookie();
  const su = await call('/api/auth/signin', { method: 'POST', body: { name: 'Sess Tester', email: e, password: 'password123' } });
  ok('sign-up sets a server-side session cookie', su.cookie.startsWith('jini_user=s1.'));
  const maxAge = Number((su.raw.match(/Max-Age=(\d+)/i) || [])[1] || 0);
  ok('cookie is persistent (survives browser restart), far beyond 30 days', maxAge > 365 * 86400);
  ok('session valid on next visit', (await me(su.cookie))?.email === e);
  const id = su.cookie.split('.')[1], h = crypto.createHash('sha256').update(id).digest('hex');
  const rec = JSON.parse(await redis(['GET', 'sess:' + h])); ok('session record stored in Redis', rec.email === e);
  rec.at = rec.rf = rec.seen = Date.now() - 400 * 864e5; await redis(['SET', 'sess:' + h, JSON.stringify(rec)]);
  const rf = await call('/api/auth/me', { cookie: su.cookie });
  ok('session still valid after 400 days of age (no fixed expiry)', rf.json.user?.email === e);
  ok('cookie lifetime is refreshed on use (rolling)', /Max-Age=\d{9,}/i.test(rf.raw));
  ok('forged session cookie rejected', (await me('jini_user=s1.' + id + '.deadbeef')) === null);
  ok('unknown session id rejected', (await me('jini_user=s1.' + 'x'.repeat(43) + '.' + hm('s:' + 'x'.repeat(43)))) === null);
  const p = Buffer.from(JSON.stringify({ e, n: 'Sess', x: Date.now() + 36e5 })).toString('base64url'), legacy = 'jini_user=' + p + '.' + hm('u:' + p);
  const lg = await call('/api/auth/me', { cookie: legacy }); ok('existing legacy cookie still logs in', lg.json.user?.email === e);
  ok('legacy cookie is upgraded to a persistent session', lg.raw.includes('jini_user=s1.'));
  const s2 = await call('/api/auth/signin', { method: 'POST', body: { email: e, password: 'password123' } }); ok('email + password sign-in works', s2.cookie.startsWith('jini_user=s1.'));
  const lo = await call('/api/auth/logout', { method: 'POST', cookie: s2.cookie }); ok('explicit logout ends that session on the server', lo.status === 200 && (await me(s2.cookie)) === null);
  ok('other sessions unaffected by one logout', (await me(su.cookie))?.email === e);
  const s3 = await call('/api/auth/signin', { method: 'POST', body: { email: e, password: 'password123' } });
  const rv = await call('/api/admin/users', { method: 'POST', cookie: A, body: { action: 'revoke_sessions', email: e, confirm: true } });
  ok('admin can revoke all sessions', rv.status === 200 && rv.json.revoked >= 2);
  ok('revoked sessions are invalid on every browser', (await me(su.cookie)) === null && (await me(s3.cookie)) === null);
  ok('revocation also kills legacy cookies issued before it', (await me(legacy)) === null);
  const s4 = await call('/api/auth/signin', { method: 'POST', body: { email: e, password: 'password123' } });
  ok('user can sign in again after revocation', (await me(s4.cookie))?.email === e);
  await call('/api/admin/users', { method: 'POST', cookie: A, body: { action: 'deactivate', email: e, confirm: true } });
  ok('deactivation invalidates the session', (await me(s4.cookie)) === null);
  { const d = await call('/api/auth/signin', { method: 'POST', body: { email: e, password: 'password123' } }); ok('deactivated user cannot sign in (403, no session)', d.status === 403 && !d.cookie); }
  await call('/api/admin/users', { method: 'POST', cookie: A, body: { action: 'activate', email: e, confirm: true } });
  ok('old sessions stay dead after re-activation', (await me(s4.cookie)) === null);
  ok('revoke needs admin session', (await call('/api/admin/users', { method: 'POST', body: { action: 'revoke_sessions', email: e, confirm: true } })).status === 401);
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
