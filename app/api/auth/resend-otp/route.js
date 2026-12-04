import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/auth';
import { dbReady } from '@/lib/users';
import { isDisabled } from '@/lib/audit';
import { issueOtp, challengeValid, otpMessage } from '@/lib/otp';
import { mailConfigured } from '@/lib/mailer';
const err = (m, s = 400, x = {}) => NextResponse.json({ error: m, ...x }, { status: s });
// Sends a new code (the old one stops working). Needs the challenge token from the first request, plus the 60-second cooldown, the hourly cap and the per-IP cap.
export async function POST(req) {
  if (!sameOrigin(req)) return err('Bad origin', 403); if (!dbReady() || !mailConfigured()) return err('Email sign-in is not available right now.', 503);
  const b = await req.json().catch(() => ({})), email = String(b.email || '').trim().toLowerCase(), chal = String(b.chal || ''), ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
  if (b.purpose !== 'login' || !email) return err('Invalid request.');
  try {
    if (!(await challengeValid(email, 'login', chal))) return err('Your session expired. Please start again.', 400, { restart: true });
    const r = await issueOtp(email, 'login', ip, { chal, deliver: !(await isDisabled(email)) });
    if (r.error) return err(otpMessage(r.error, r), r.error === 'MAIL' ? 502 : 429, { retryAfter: r.retryAfter });
    return NextResponse.json({ ok: true, retryAfter: r.retryAfter });
  } catch { return err('Could not send the code. Try again.', 502); }
}
