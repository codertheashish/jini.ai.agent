import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/auth';
import { dbReady, createUser, restartUnverified, limited } from '@/lib/users';
import { issueOtp, otpMessage } from '@/lib/otp';
import { mailConfigured } from '@/lib/mailer';
const err = (m, s = 400, x = {}) => NextResponse.json({ error: m, ...x }, { status: s });
// Step 1 of 2: create the account as UNVERIFIED and email a 6-digit code. No session is created until the code is verified (/api/auth/verify-otp).
export async function POST(req) {
  if (!sameOrigin(req)) return err('Bad origin', 403);
  if (!dbReady()) return err('Email accounts are not set up yet. Please use Google sign-in.', 503);
  if (!mailConfigured()) return err('Email verification is not available right now. Please try again later or use Google sign-in.', 503);
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
  if (limited('su' + ip)) return err('Too many attempts. Try again later.', 429);
  const b = await req.json().catch(() => ({}));
  const name = String(b.name || '').trim().slice(0, 60), email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
  if (!name) return err('Enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) return err('Enter a valid email.');
  if (pw.length < 8 || pw.length > 100) return err('Password must be 8 to 100 characters.');
  try {
    if (!(await createUser(email, name, pw)) && !(await restartUnverified(email, name, pw))) return err('An account with this email already exists. Sign in instead.', 409);
    const r = await issueOtp(email, 'signup', ip); if (r.error) return err(otpMessage(r.error, r), r.error === 'MAIL' ? 502 : 429, { retryAfter: r.retryAfter });
    return NextResponse.json({ ok: true, otp: true, purpose: 'signup', email, chal: r.chal, retryAfter: r.retryAfter });
  } catch { return err('Could not create the account. Try again.', 502); }
}
