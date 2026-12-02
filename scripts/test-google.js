// Google sign-in test against the real route code, with Google itself mocked (see mock-google-preload.js).
const crypto = require('crypto');
const B = process.env.BASE || 'http://localhost:3333', S = process.env.SESSION_SECRET;
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };
const A = (() => { const v = String(Date.now() + 36e5); return 'jini_admin=' + v + '.' + crypto.createHmac('sha256', S).update(v).digest('hex'); })();
const raw = (p, cookie, method = 'GET', body) => fetch(B + p, { method, redirect: 'manual', headers: { ...(cookie ? { Cookie: cookie } : {}), Origin: B, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
const ck = (r) => Object.fromEntries((r.headers.getSetCookie?.() || []).map((c) => { const [kv] = c.split(';'); const i = kv.indexOf('='); return [kv.slice(0, i), c.includes('Max-Age=0') ? '' : kv.slice(i + 1)]; }));
async function login(code, { state = true, next } = {}) {
  const s = await raw('/api/auth/google'); const c = ck(s), st = c.g_state; const loc = s.headers.get('location') || '';
  const cookie = `g_state=${st}` + (next ? `; g_next=${encodeURIComponent(next)}` : '');
  const r = await raw(`/api/auth/google/callback?code=${encodeURIComponent(code)}&state=${state ? st : 'wrong'}`, cookie); const rc = ck(r);
  return { loc, start: s, status: r.status, to: r.headers.get('location') || '', user: rc.jini_user ? 'jini_user=' + rc.jini_user : '', setCookie: (r.headers.getSetCookie?.() || []).find((x) => x.startsWith('jini_user=')) || '' };
}
const me = async (c) => (await (await raw('/api/auth/me', c)).json()).user;
(async () => {
  const e = `g${Date.now().toString(36)}@gmail.com`;
  const s = await raw('/api/auth/google'); ok('Google sign-in starts: redirects to Google with a state cookie', s.status >= 300 && s.status < 400 && (s.headers.get('location') || '').startsWith('https://accounts.google.com/') && !!ck(s).g_state);
  const w = await login('ok|' + e, { state: false }); ok('wrong OAuth state is rejected (CSRF protection)', w.to.includes('/login?error=google') && !w.user);
  const b = await login('bad'); ok('failed code exchange is rejected', b.to.includes('/login?error=google') && !b.user);
  const un = await login('unverified|' + e); ok('unverified Google email is rejected', un.to.includes('/login?error=google') && !un.user);
  const g = await login('ok|' + e, { next: '/profile' }); ok('valid Google sign-in redirects to the requested page', g.status >= 300 && g.to.endsWith('/profile'));
  ok('Google sign-in creates a persistent, server-side session', g.user.startsWith('jini_user=s1.') && Number((g.setCookie.match(/Max-Age=(\d+)/i) || [])[1]) > 365 * 86400);
  ok('session works on the next visit', (await me(g.user))?.email === e);
  const g2 = await login('ok|' + e); ok('signing in again with Google reuses the same account', (await me(g2.user))?.email === e);
  ok('open-redirect attempt in g_next is ignored', (await login('ok|' + e, { next: '//evil.example' })).to === B + '/');
  const lo = await raw('/api/auth/logout', g.user, 'POST'); ok('logout ends that Google session', lo.status === 200 && (await me(g.user)) === null && (await me(g2.user))?.email === e);
  const rv = await raw('/api/admin/users', A, 'POST', { action: 'revoke_sessions', email: e, confirm: true }); ok('admin revoke ends all Google sessions', rv.status === 200 && (await me(g2.user)) === null);
  await raw('/api/admin/users', A, 'POST', { action: 'deactivate', email: e, confirm: true });
  const d = await login('ok|' + e); ok('a deactivated account cannot sign in with Google', d.to.includes('/login?error=disabled') && !d.user);
  await raw('/api/admin/users', A, 'POST', { action: 'activate', email: e, confirm: true });
  const pe = `pw${Date.now().toString(36)}@gmail.com`; await require('./auth-helper').signup(B, { name: 'Pw User', email: pe, password: 'password123' });
  ok('an existing email/password account can also sign in with Google', (await me((await login('ok|' + pe)).user))?.email === pe);
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
