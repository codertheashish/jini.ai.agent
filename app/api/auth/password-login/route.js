import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/auth';
import { dbReady, resolveUser, checkPw, needsRehash, hashPw, saveUser } from '@/lib/users';
import { startSession } from '@/lib/session';
import { logLogin, isDisabled } from '@/lib/audit';
import { hit } from '@/lib/trial';
import { validateEmail } from '@/lib/passwordRules';
const err = (m, s = 400, x = {}) => NextResponse.json({ error: m, ...x }, { status: s });
const num = (k, d) => { const n = Number(process.env[k]); return Number.isFinite(n) && n > 0 ? n : d; };
let dummy; const dummyHash = () => (dummy ||= hashPw('timing-only-not-a-real-password')); // so "no such account" takes as long as "wrong password"
// Email + password sign-in. Works for accounts created on /signup and for older accounts (legacy scrypt hashes are upgraded to bcrypt on success).
// Google sign-in is separate and unchanged. There is no email-code (OTP) login and no email verification step.
export async function POST(req) {
  if (!sameOrigin(req)) return err('Bad origin', 403);
  if (!dbReady()) return err('Sign-in is not available right now. Please try again later.', 503);
  let b; try { b = await req.json(); } catch { return err('Invalid request.'); }
  const e = validateEmail(b?.email), pw = b?.password;
  if (!e.ok || typeof pw !== 'string' || !pw || pw.length > 128) return err('Enter your email and password.');
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x', email = e.value;
  try {
    if ((await hit('rl:pw:ip:' + ip, num('PASSWORD_IP_LIMIT', 40), 900)) || (await hit('rl:pw:e:' + email, num('PASSWORD_EMAIL_LIMIT', 8), 900))) return err('Too many sign-in attempts. Please wait 15 minutes and try again.', 429);
    const { user } = await resolveUser(email); // also finds old records stored with capital letters
    const fail = (reason, known) => { logLogin(req, { email, name: user?.name || '', method: 'password', ok: false, reason, known }); };
    if (!user) { checkPw(pw, dummyHash()); fail('unknown', false); return err('Email or password is incorrect.', 401); }
    if (!user.hash) { fail('no_password', true); return err('This account has no password yet. Sign in with Google and add a password in My profile, or contact support to have one set for you.', 401, { code: 'NO_PASSWORD' }); }
    if (!checkPw(pw, user.hash)) { fail('wrong_password', true); return err('Email or password is incorrect.', 401); }
    if (await isDisabled(email)) { fail('deactivated', true); return err('This account has been deactivated. Please contact support.', 403); }
    if (needsRehash(user.hash)) await saveUser(email, { ...user, hash: hashPw(pw) }).catch(() => {}); // old scrypt hash -> bcrypt
    logLogin(req, { email, name: user.name, method: 'password', ok: true, reason: '', known: true });
    const res = NextResponse.json({ ok: true }); await startSession(req, res, { email, name: user.name }); return res;
  } catch { return err('Could not sign you in. Please try again.', 502); }
}
