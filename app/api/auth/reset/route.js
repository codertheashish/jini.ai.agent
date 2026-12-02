import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/auth';
import { dbReady, getUser, saveUser, hashPw } from '@/lib/users';
import { verifyOtp, otpMessage } from '@/lib/otp';
import { revokeAllSessions } from '@/lib/session';
const err = (m, s = 400, x = {}) => NextResponse.json({ error: m, ...x }, { status: s });
// Forgot password, step 2: the emailed code + a new password. Success signs the account out everywhere; the user then signs in normally (with a fresh code).
export async function POST(req) {
  if (!sameOrigin(req)) return err('Bad origin', 403); if (!dbReady()) return err('Service unavailable.', 503);
  const b = await req.json().catch(() => ({})), email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
  if (pw.length < 8 || pw.length > 100) return err('Password must be 8 to 100 characters.');
  try {
    const r = await verifyOtp(email, 'reset', String(b.chal || ''), String(b.code || '')); if (!r.ok) return err(otpMessage(r.error, r), r.error === 'TOO_MANY' ? 429 : 400, { code: r.error });
    const u = await getUser(email); if (!u) return err(otpMessage('EXPIRED'));
    const { pwReset, ...rest } = u; await saveUser(email, { ...rest, hash: hashPw(pw), verified: true, verifiedAt: u.verifiedAt || Date.now(), pwChangedAt: Date.now() }); // proving the mailbox also verifies the email
    await revokeAllSessions(email);
    return NextResponse.json({ ok: true });
  } catch { return err('Could not reset the password. Try again.', 502); }
}
