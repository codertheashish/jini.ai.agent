import crypto from 'crypto';
import { cookies } from 'next/headers';
import { cmd, dbReady } from './redis';
// Persistent, revocable sessions. The cookie holds a random session id; the server record lives in Redis and has NO expiry.
// A session ends only when the user logs out, an admin revokes it, or the account is deactivated.
export const UCOOKIE = 'jini_user';
const YEAR = 365 * 864e5, LEGACY_MS = 30 * 864e5, REFRESH_MS = 864e5;
const sec = () => process.env.SESSION_SECRET || '';
const hmac = (p, pre) => crypto.createHmac('sha256', sec()).update(pre + p).digest('hex');
const sig = (p) => hmac(p, 'u:'); // legacy signature (kept so existing cookies and tests keep working)
const eq = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

// ---- legacy stateless token (still accepted, upgraded to a real session on next use; also the fallback when Redis is not configured) ----
export function makeUserToken(u, ttl = LEGACY_MS) { const p = Buffer.from(JSON.stringify({ e: u.email, n: u.name, x: Date.now() + ttl })).toString('base64url'); return p + '.' + sig(p); }
export function readUserToken(t) {
  if (!t || sec().length < 32) return null; const [p, s] = String(t).split('.'); if (!p || !s) return null;
  if (!eq(sig(p), s)) return null;
  try { const d = JSON.parse(Buffer.from(p, 'base64url').toString()); return d.x > Date.now() ? { email: d.e, name: d.n, exp: d.x } : null; } catch { return null; }
}

const opts = (req) => ({ httpOnly: true, secure: req ? new URL(req.url).protocol === 'https:' : process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 10 * YEAR / 1e3 });
const put = (res, req, v) => res.cookies.set(UCOOKIE, v, opts(req));

// Creates a new server-side session and sets the long-lived cookie on `res`.
export async function startSession(req, res, u) {
  if (!dbReady()) { put(res, req, makeUserToken(u, 10 * YEAR)); return; } // no database: stateless fallback (cannot be revoked)
  const id = crypto.randomBytes(32).toString('base64url'), h = sha(id), now = Date.now();
  try {
    await cmd(['SET', 'sess:' + h, JSON.stringify({ email: u.email, name: u.name, at: now, seen: now, rf: now, ua: String(req?.headers.get('user-agent') || '').slice(0, 120) })]);
    await cmd(['SADD', 'usess:' + u.email, h]);
    put(res, req, 's1.' + id + '.' + hmac(id, 's:'));
  } catch { put(res, req, makeUserToken(u, 10 * YEAR)); }
}

const isDis = async (email) => { try { return (await cmd(['SISMEMBER', 'idx:disabled', email])) === 1; } catch { return false; } };
// Resolves a cookie value to { user, upgrade? }. `upgrade` = a new cookie value the caller should set (legacy -> session, or rolling refresh).
export async function resolveSession(value) {
  if (!value || sec().length < 32) return { user: null };
  if (value.startsWith('s1.')) {
    const [, id, s] = value.split('.'); if (!id || !s || !eq(hmac(id, 's:'), s)) return { user: null };
    if (!dbReady()) return { user: null };
    try {
      const h = sha(id), raw = await cmd(['GET', 'sess:' + h]); if (!raw) return { user: null };
      const r = JSON.parse(raw); if (await isDis(r.email)) return { user: null };
      const now = Date.now(), refresh = now - (r.rf || 0) > REFRESH_MS;
      if (refresh) { r.rf = r.seen = now; await cmd(['SET', 'sess:' + h, JSON.stringify(r)]).catch(() => {}); }
      return { user: { email: r.email, name: r.name }, refresh: refresh ? value : null };
    } catch { return { user: null }; }
  }
  const l = readUserToken(value); if (!l) return { user: null };
  if (dbReady()) {
    try {
      if (await isDis(l.email)) return { user: null };
      const min = Number(await cmd(['GET', 'sessmin:' + l.email])) || 0; if (min && l.exp - LEGACY_MS <= min) return { user: null }; // revoked after it was issued
    } catch { /* database hiccup: keep the existing login rather than logging people out */ }
  }
  return { user: { email: l.email, name: l.name }, legacy: true };
}
// For route handlers: current user from the request cookie, or null.
export async function currentUser() { return (await resolveSession((await cookies()).get(UCOOKIE)?.value)).user; }

export async function endSession(value) { // logout: removes this one session
  try {
    if (!value || !value.startsWith('s1.') || !dbReady()) return; const id = value.split('.')[1]; if (!id) return; const h = sha(id), raw = await cmd(['GET', 'sess:' + h]);
    await cmd(['DEL', 'sess:' + h]); if (raw) await cmd(['SREM', 'usess:' + JSON.parse(raw).email, h]);
  } catch {}
}
// Security revocation: ends every session of an account (all devices/browsers), including legacy cookies.
export async function revokeAllSessions(email) {
  const hs = await cmd(['SMEMBERS', 'usess:' + email]) || [];
  if (hs.length) await cmd(['DEL', ...hs.map((h) => 'sess:' + h)]);
  await cmd(['DEL', 'usess:' + email]); await cmd(['SET', 'sessmin:' + email, String(Date.now())]);
  return hs.length;
}
export async function sessionCount(email) { try { return await cmd(['SCARD', 'usess:' + email]); } catch { return 0; } }
// Kept for compatibility with older imports.
export const setUserCookie = (res, u) => put(res, null, makeUserToken(u, 10 * YEAR));
