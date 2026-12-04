import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/auth';
import { dbReady } from '@/lib/users';
import { logLogin, isDisabled } from '@/lib/audit';
import { issueOtp, otpMessage } from '@/lib/otp';
import { mailConfigured } from '@/lib/mailer';
const err = (m, s = 400, x = {}) => NextResponse.json({ error: m, ...x }, { status: s });
// Email login, step 1 of 2. Takes ONLY an email address (a password, if an old page still sends one, is ignored) and emails a 6-digit code.
// The answer is identical for every address: it never reveals whether an account exists or is deactivated. No session is created here.
export async function POST(req) {
  if (!sameOrigin(req)) return err('Bad origin', 403);
  if (!dbReady()) return err('Email sign-in is not available right now. Please use Google sign-in.', 503);
  if (!mailConfigured()) return err('Email sign-in is not available right now. Please try again later or use Google sign-in.', 503);
  const email = String((await req.json().catch(() => ({}))).email || '').trim().toLowerCase(), ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) return err('Enter a valid email address.');
  try {
    const dead = await isDisabled(email); // a deactivated account silently gets no email (the monitor records it); the visitor sees the same screen as everyone
    if (dead) logLogin(req, { email, name: '', method: 'email', ok: false, reason: 'deactivated', known: true });
    const r = await issueOtp(email, 'login', ip, { deliver: !dead });
    if (r.error) return err(otpMessage(r.error, r), r.error === 'MAIL' ? 502 : 429, { retryAfter: r.retryAfter });
    return NextResponse.json({ ok: true, otp: true, purpose: 'login', email, chal: r.chal, retryAfter: r.retryAfter });
  } catch { return err('Could not send the code. Try again.', 502); }
}
