import { after } from 'next/server';
import { cmd } from './redis';
import { sheet } from './sheets';
export const ipOf = (req) => (req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || '').split(',')[0].trim() || 'unknown';
const iso = (t) => new Date(t).toISOString().replace('T', ' ').slice(0, 19);
export function track(p) { try { after(p); } catch { /* outside a request: the promise already runs */ } } // runs after the response, so it can never slow or break a login
const push = async (k, v, n) => { await cmd(['LPUSH', k, JSON.stringify(v)]); await cmd(['LTRIM', k, 0, n - 1]); };
export const isDisabled = async (email) => { try { return (await cmd(['SISMEMBER', 'idx:disabled', email])) === 1; } catch { return false; } };
export function logLogin(req, { email, name = '', method, ok, reason = '', known = false }) {
  const ev = { t: Date.now(), email, name, method, ok, reason, ip: ipOf(req) };
  track((async () => {
    try { await push('log:logins', ev, 5000); if (known) await push('log:u:' + email, ev, 200); if (ok) { await cmd(['SET', 'last:' + email, String(ev.t)]); await cmd(['INCR', 'lc:' + email]); } } catch {}
    await sheet('Logins', [iso(ev.t), name, email, method, ok ? 'success' : 'failed', reason, ev.ip]);
  })());
}
export const userEvent = (type, email, name = '') => track(sheet('Events', [iso(Date.now()), type, 'user', email, name]));
export async function adminLog(req, action, target = '', details = '') {
  const ev = { t: Date.now(), action, target, details: String(details).slice(0, 200), ip: ipOf(req) };
  try { await push('log:admin', ev, 2000); } catch {}
  track(sheet('Events', [iso(ev.t), action, 'admin', target, ev.details]));
}
