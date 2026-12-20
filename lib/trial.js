import crypto from 'crypto';
import { cmd } from './redis';
export const TRIAL_DAYS = 7, DAY = 864e5;
const sec = () => process.env.SESSION_SECRET || '';
const pepper = () => process.env.DEVICE_PEPPER || sec();
export const nowMs = () => Date.now(); // always the SERVER clock (UTC epoch ms); never trust the client
// The desktop sends SHA-256(machine id + app salt). We hash it again with a server-only pepper, so the stored id is not reversible.
export const deviceIdOf = (hash) => crypto.createHmac('sha256', pepper()).update('dev:' + hash).digest('hex').slice(0, 40);
const sig = (p) => crypto.createHmac('sha256', sec()).update('d:' + p).digest('hex');
export const makeDeviceToken = (d) => { const p = Buffer.from(JSON.stringify({ d, i: nowMs() })).toString('base64url'); return p + '.' + sig(p); };
export function readDeviceToken(h) {
  const t = String(h || '').replace(/^Bearer\s+/i, ''); if (sec().length < 32) return null;
  const [p, s] = t.split('.'); if (!p || !s) return null; const e = sig(p);
  if (e.length !== s.length || !crypto.timingSafeEqual(Buffer.from(e), Buffer.from(s))) return null;
  try { return JSON.parse(Buffer.from(p, 'base64url').toString()).d || null; } catch { return null; }
}
export const getJ = async (k) => { const v = await cmd(['GET', k]); return v ? JSON.parse(v) : null; };
export const setJ = (k, o) => cmd(['SET', k, JSON.stringify(o)]);
export async function hit(key, limit, ttl) { const n = await cmd(['INCR', key]); if (n === 1) await cmd(['EXPIRE', key, ttl]); return n > limit; }
export function stateOf(a, now = nowMs()) {
  if (!a) return { state: 'not_activated' };
  if (a.status === 'trial_denied' && a.subscription !== 'active') return { state: 'no_trial', email: a.email, serverTime: now };
  const left = (a.expiry || 0) - now, daysLeft = Math.max(0, Math.ceil(left / DAY));
  const state = a.subscription === 'active' ? 'subscribed' : left > 0 ? 'trial_active' : 'trial_expired';
  return { state, email: a.email, trialStart: a.start, trialExpires: a.expiry, daysLeft, notify: state === 'trial_active' && daysLeft <= 3 ? daysLeft : null, subscription: a.subscription || 'none', serverTime: now };
}
export const isAllowed = (st) => st.state === 'trial_active' || st.state === 'subscribed';
// Short non-blocking locks (SET NX) serialise activation per account and per device, which prevents trial races.
async function withLocks(keys, fn) {
  const held = [];
  try {
    for (const k of keys) { if ((await cmd(['SET', 'lock:' + k, '1', 'NX', 'EX', '10'])) !== 'OK') return { busy: true }; held.push(k); }
    return await fn();
  } finally { for (const k of held) await cmd(['DEL', 'lock:' + k]).catch(() => {}); }
}
// opts.paid: the account already holds a verified paid plan, so activating must NOT hand out the free 7-day trial (the trial is only for people who chose the free trial).
export async function activate(email, id, opts = {}) {
  return withLocks(['acct:' + email, 'device:' + id], async () => {
    const now = nowMs(), a = await getJ('acct:' + email), d = await getJ('device:' + id), bind = () => cmd(['SET', 'devacct:' + id, email]);
    await cmd(['SADD', 'devemails:' + id, email]); const seen = await cmd(['SCARD', 'devemails:' + id]);
    if (seen >= 3) await cmd(['SADD', 'idx:flagged', id]);
    if (a) {
      if (a.deviceId && a.deviceId !== id) return { error: 'ACCOUNT_ON_OTHER_DEVICE' };
      if (!a.deviceId) { if (d && d.email !== email) return { error: 'DEVICE_BELONGS_TO_OTHER' }; a.deviceId = id; a.deviceAt = now; await setJ('acct:' + email, a); if (!d) await setJ('device:' + id, { email, at: now }); }
      await bind(); return { acct: a, restored: true };
    }
    const base = { email, deviceId: id, deviceAt: now, subscription: 'none' };
    if (d) { const x = { ...base, status: 'trial_denied' }; await setJ('acct:' + email, x); await cmd(['SADD', 'idx:accts', email]); await bind(); return { acct: x, denied: true }; }
    const x = opts.paid ? { ...base, status: 'trial', start: now, expiry: now, trialSkipped: 'paid' } : { ...base, status: 'trial', start: now, expiry: now + TRIAL_DAYS * DAY }; // paid: a zero-day trial window, so when the paid time ends the account asks to renew instead of silently getting free days
    await setJ('device:' + id, { email, at: now }); await setJ('acct:' + email, x); await cmd(['SADD', 'idx:accts', email]); await bind(); return { acct: x, created: true, paid: !!opts.paid };
  });
}
