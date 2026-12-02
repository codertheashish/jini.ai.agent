import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { guard, bad, page } from '@/lib/adminapi';
import { cmd } from '@/lib/redis';
import { loadUsers, scanUsers, mget } from '@/lib/adminusers';
import { hashPw } from '@/lib/users';
import { stateOf } from '@/lib/trial';
import { adminLog } from '@/lib/audit';
import { revokeAllSessions } from '@/lib/session';
export async function GET(req) {
  const g = await guard(req); if (g) return g;
  try {
    const u = new URL(req.url).searchParams, q = (u.get('q') || '').toLowerCase().trim(), st = u.get('status') || 'all', me = u.get('method') || 'all';
    const all = (await loadUsers()).filter((r) => (!q || r.email.includes(q) || r.name.toLowerCase().includes(q)) && (st === 'all' || (st === 'inactive') === r.disabled) && (me === 'all' || r.method === me)).sort((a, b) => b.created - a.created);
    const p = page(all, u, 10), accts = await mget(p.rows.map((r) => 'acct:' + r.email));
    p.rows = p.rows.map((r, i) => { const t = stateOf(accts[i] ? JSON.parse(accts[i]) : null); return { ...r, trial: t.state, daysLeft: t.daysLeft ?? null }; });
    return NextResponse.json(p);
  } catch { return bad('Service unavailable.', 502); }
}
// Sensitive actions need { confirm: true } (and the typed email for password resets) - enforced here, not just in the browser.
export async function POST(req) {
  const g = await guard(req, true); if (g) return g;
  const b = await req.json().catch(() => ({})), email = String(b.email || '').toLowerCase(), act = b.action;
  try {
    if (act === 'rescan') { const n = await scanUsers(); await adminLog(req, 'users.rescan', '', n + ' accounts found'); return NextResponse.json({ ok: true, found: n }); }
    if (!['activate', 'deactivate', 'reset_password', 'revoke_sessions'].includes(act)) return bad('Unknown action.');
    if (b.confirm !== true) return bad('Confirmation required.');
    const raw = await cmd(['GET', 'user:' + email]); if (!raw) return bad('User not found.', 404);
    if (act === 'activate') { await cmd(['SREM', 'idx:disabled', email]); await adminLog(req, 'user.activate', email); }
    else if (act === 'deactivate') { await cmd(['SADD', 'idx:disabled', email]); await revokeAllSessions(email); await adminLog(req, 'user.deactivate', email); }
    else if (act === 'revoke_sessions') { const n = await revokeAllSessions(email); await adminLog(req, 'user.revoke_sessions', email, n + ' sessions ended'); return NextResponse.json({ ok: true, revoked: n }); }
    else {
      const u = JSON.parse(raw); if (!u.hash) return bad('This account signs in with Google, so it has no password to reset.');
      if (b.confirmEmail !== email) return bad('Type the user email to confirm.');
      const temp = crypto.randomBytes(9).toString('base64url'); u.hash = hashPw(temp); u.pwReset = Date.now();
      await cmd(['SET', 'user:' + email, JSON.stringify(u)]); await revokeAllSessions(email); await adminLog(req, 'user.reset_password', email, 'temporary password issued');
      return NextResponse.json({ ok: true, tempPassword: temp });
    }
    return NextResponse.json({ ok: true });
  } catch { return bad('Service unavailable.', 502); }
}
