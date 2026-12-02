import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/auth';
import { dbReady, getUser, checkPw, limited, needsRehash, hashPw, saveUser } from '@/lib/users';
import { logLogin, isDisabled } from '@/lib/audit';
import { hit } from '@/lib/trial';
import { issueOtp, otpMessage } from '@/lib/otp';
import { mailConfigured } from '@/lib/mailer';
const err = (m, s = 400, x = {}) => NextResponse.json({ error: m, ...x }, { status: s });
// Step 1 of 2: check email + password, then email a FRESH 6-digit code. Access is granted only by /api/auth/verify-otp.
export async function POST(req) {
  if (!sameOrigin(req)) return err('Bad origin', 403);
  if (!dbReady()) return err('Email accounts are not set up yet. Please use Google sign-in.', 503);
  const b = await req.json().catch(() => ({})); const email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || ''), ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
  if (limited('si' + email + ip)) return err('Too many attempts. Try again in 15 minutes.', 429);
  try {
    if (await hit('rl:si:' + email, 10, 900)) return err('Too many attempts. Try again in 15 minutes.', 429); // shared across servers, so it cannot be dodged
    const u = await getUser(email);
    if (u && !u.hash) { logLogin(req, { email, name: u.name, method: 'email', ok: false, reason: 'google_account', known: true }); return err('This email uses Google sign-in. Choose Continue with Google.'); }
    if (!u || !checkPw(pw, u.hash)) { logLogin(req, { email, name: u ? u.name : '', method: 'email', ok: false, reason: u ? 'wrong_password' : 'unknown_email', known: !!u }); return err('Wrong email or password.', 401); }
    if (await isDisabled(email)) { logLogin(req, { email, name: u.name, method: 'email', ok: false, reason: 'deactivated', known: true }); return err('This account has been deactivated. Please contact support.', 403); }
    if (!mailConfigured()) return err('Email verification is not available right now. Please try again later or use Google sign-in.', 503);
    if (needsRehash(u.hash)) await saveUser(email, { ...u, hash: hashPw(pw) }); // upgrade an old scrypt hash to bcrypt now that we know the password is right
    const purpose = u.verified === false ? 'signup' : 'login'; // an unverified account must finish email verification first
    const r = await issueOtp(email, purpose, ip); if (r.error) return err(otpMessage(r.error, r), r.error === 'MAIL' ? 502 : 429, { retryAfter: r.retryAfter });
    return NextResponse.json({ ok: true, otp: true, purpose, email, chal: r.chal, retryAfter: r.retryAfter });
  } catch { return err('Could not sign in. Try again.', 502); }
}
