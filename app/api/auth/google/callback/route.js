import { NextResponse } from 'next/server';
import { dbReady, upsertGoogle, markVerified } from '@/lib/users';
import { startSession } from '@/lib/session';
import { logLogin, isDisabled, userEvent } from '@/lib/audit';
export async function GET(req) {
  const u = new URL(req.url), o = u.origin, fail = () => { logLogin(req, { email: '', method: 'google', ok: false, reason: 'google_failed' }); return NextResponse.redirect(o + '/login?error=google'); };
  const code = u.searchParams.get('code'), st = u.searchParams.get('state'), ck = req.cookies.get('g_state')?.value;
  if (!code || !st || st !== ck) return fail();
  try {
    const t = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, redirect_uri: o + '/api/auth/google/callback', grant_type: 'authorization_code' }) }).then((r) => r.json());
    if (!t.access_token) return fail();
    const p = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: 'Bearer ' + t.access_token } }).then((r) => r.json());
    if (!p.email || !p.email_verified) return fail();
    const email = p.email.toLowerCase(), name = String(p.name || email.split('@')[0]).slice(0, 60);
    let isNew = false; if (dbReady()) { isNew = await upsertGoogle(email, name).catch(() => false); if (!isNew) await markVerified(email, req.cookies.get('jini_reg')?.value).catch(() => {}); } // Google has verified this mailbox
    if (await isDisabled(email)) { logLogin(req, { email, name, method: 'google', ok: false, reason: 'deactivated', known: true }); return NextResponse.redirect(o + '/login?error=disabled'); }
    logLogin(req, { email, name, method: 'google', ok: true, reason: isNew ? 'signup' : '', known: true }); if (isNew) userEvent('signup', email, name);
    const nx = req.cookies.get('g_next')?.value || '/'; const res = NextResponse.redirect(o + (/^\/(?!\/)/.test(nx) ? nx : '/')); res.cookies.set('g_next', '', { path: '/', maxAge: 0 }); await startSession(req, res, { email, name }); res.cookies.set('g_state', '', { path: '/', maxAge: 0 }); return res;
  } catch { return fail(); }
}
