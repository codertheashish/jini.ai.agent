import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/auth';
import { dbReady, resolveUser, createPasswordless, markVerified } from '@/lib/users';
import { startSession } from '@/lib/session';
import { logLogin, isDisabled, userEvent } from '@/lib/audit';
import { verifyOtp, otpMessage } from '@/lib/otp';
const err = (m, s = 400, x = {}) => NextResponse.json({ error: m, ...x }, { status: s });
// Email login, step 2 of 2. Only here is a session created. The code is checked on the server (HMAC, 5 minutes, single use, 5 tries).
// An existing account (password, Google or email) is logged in as-is, keeping its data, subscription, trial and devices. A brand-new email gets one account.
export async function POST(req) {
  if (!sameOrigin(req)) return err('Bad origin', 403);
  if (!dbReady()) return err('Service unavailable.', 503);
  const b = await req.json().catch(() => ({})), email = String(b.email || '').trim().toLowerCase();
  if (!email || b.purpose !== 'login') return err('Invalid request.');
  try {
    const r = await verifyOtp(email, 'login', String(b.chal || ''), String(b.code || ''));
    if (!r.ok) { logLogin(req, { email, name: '', method: 'email', ok: false, reason: 'wrong_otp', known: true }); return err(otpMessage(r.error, r), r.error === 'TOO_MANY' ? 429 : 400, { code: r.error }); }
    if (await isDisabled(email)) { logLogin(req, { email, name: '', method: 'email', ok: false, reason: 'deactivated', known: true }); return err('This account has been deactivated. Please contact support.', 403); }
    let { user: u } = await resolveUser(email), isNew = false;
    if (!u) { const c = await createPasswordless(email); u = c.user; isNew = c.isNew; } else if (u.verified === false) await markVerified(email); // proving the mailbox verifies it
    if (!u) return err('Could not sign you in. Try again.', 502);
    logLogin(req, { email, name: u.name, method: 'email', ok: true, reason: isNew ? 'signup' : '', known: true }); if (isNew) userEvent('signup', email, u.name);
    const res = NextResponse.json({ ok: true, isNew }); await startSession(req, res, { email, name: u.name }); return res;
  } catch { return err('Could not verify the code. Try again.', 502); }
}
