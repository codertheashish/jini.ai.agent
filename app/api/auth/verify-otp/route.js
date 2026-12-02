import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/auth';
import { dbReady, getUser, markVerified } from '@/lib/users';
import { startSession } from '@/lib/session';
import { logLogin, isDisabled, userEvent } from '@/lib/audit';
import { verifyOtp, otpMessage } from '@/lib/otp';
const err = (m, s = 400, x = {}) => NextResponse.json({ error: m, ...x }, { status: s });
// Step 2 of 2 (sign-up verification or sign-in). Only here is a session created.
export async function POST(req) {
  if (!sameOrigin(req)) return err('Bad origin', 403);
  if (!dbReady()) return err('Service unavailable.', 503);
  const b = await req.json().catch(() => ({})), email = String(b.email || '').trim().toLowerCase(), purpose = b.purpose === 'signup' ? 'signup' : b.purpose === 'login' ? 'login' : '';
  if (!purpose || !email) return err('Invalid request.');
  try {
    const r = await verifyOtp(email, purpose, String(b.chal || ''), String(b.code || ''));
    if (!r.ok) { logLogin(req, { email, name: '', method: 'email', ok: false, reason: 'wrong_otp', known: true }); return err(otpMessage(r.error, r), r.error === 'TOO_MANY' ? 429 : 400, { code: r.error }); }
    const u = await getUser(email); if (!u || !u.hash) return err('Invalid request.');
    if (await isDisabled(email)) { logLogin(req, { email, name: u.name, method: 'email', ok: false, reason: 'deactivated', known: true }); return err('This account has been deactivated. Please contact support.', 403); }
    const wasUnverified = u.verified === false; await markVerified(email);
    logLogin(req, { email, name: u.name, method: 'email', ok: true, reason: purpose === 'signup' && wasUnverified ? 'signup' : '', known: true }); if (purpose === 'signup' && wasUnverified) userEvent('signup', email, u.name);
    const res = NextResponse.json({ ok: true }); await startSession(req, res, { email, name: u.name }); return res;
  } catch { return err('Could not verify the code. Try again.', 502); }
}
