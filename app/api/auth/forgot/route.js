import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/auth';
import { dbReady, getUser } from '@/lib/users';
import { isDisabled } from '@/lib/audit';
import { issueOtp, otpMessage } from '@/lib/otp';
import { mailConfigured } from '@/lib/mailer';
const err = (m, s = 400, x = {}) => NextResponse.json({ error: m, ...x }, { status: s });
// Forgot password, step 1. The answer is identical whether or not the email has an account, so this cannot be used to discover who is registered.
export async function POST(req) {
  if (!sameOrigin(req)) return err('Bad origin', 403); if (!dbReady() || !mailConfigured()) return err('Password reset is not available right now. Please try again later.', 503);
  const email = String((await req.json().catch(() => ({}))).email || '').trim().toLowerCase(), ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) return err('Enter a valid email.');
  try {
    const u = await getUser(email), exists = !!u && !(await isDisabled(email)), r = await issueOtp(email, 'reset', ip, { deliver: exists });
    if (r.error) return err(otpMessage(r.error, r), r.error === 'MAIL' ? 502 : 429, { retryAfter: r.retryAfter });
    return NextResponse.json({ ok: true, email, chal: r.chal, retryAfter: r.retryAfter });
  } catch { return err('Could not start the reset. Try again.', 502); }
}
