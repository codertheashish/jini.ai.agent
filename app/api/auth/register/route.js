import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { logLogin, userEvent } from '@/lib/audit';
import { sameOrigin } from '@/lib/auth';
import { dbReady, resolveUser, createUser } from '@/lib/users';
import { hit } from '@/lib/trial';
import { validateName, validateEmail, validatePassword } from '@/lib/passwordRules';
const err = (m, s = 400, x = {}) => NextResponse.json({ error: m, ...x }, { status: s });
const num = (k, d) => { const n = Number(process.env[k]); return Number.isFinite(n) && n > 0 ? n : d; };
// Create Account. Validates name, email and password on the server (the page's checks are only a convenience), stores the password
// ONLY as a bcrypt hash, never overwrites an existing account, and does NOT sign the visitor in: the page sends them to Login.
export async function POST(req) {
  if (!sameOrigin(req)) return err('Bad origin', 403);
  if (!dbReady()) return err('Registration is not available right now. Please try again later.', 503);
  let b; try { b = await req.json(); } catch { return err('Invalid request.'); } if (!b || typeof b !== 'object') return err('Invalid request.');
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
  const n = validateName(b.name), e = validateEmail(b.email), p = validatePassword(b.password), fields = {};
  if (!n.ok) fields.name = n.error; if (!e.ok) fields.email = e.error; if (!p.ok) fields.password = p.errors;
  if (Object.keys(fields).length) return err('Please fix the highlighted fields.', 400, { fields });
  try {
    if ((await hit('rl:reg:ip:' + ip, num('REGISTER_IP_HOURLY_LIMIT', 10), 3600)) || (await hit('rl:reg:e:' + e.value, 5, 3600))) return err('Too many sign-up attempts. Please try again in a while.', 429);
    const { user } = await resolveUser(e.value); // also finds old records stored with capital letters, so nobody gets a second account
    if (user) { // an existing account is NEVER overwritten (verified or not), so nobody can replace another person's registration or password
      return err('An account with this email already exists. Sign in instead.', 409, { fields: { email: 'An account with this email already exists.' }, exists: true });
    }
    const ticket = crypto.randomBytes(24).toString('base64url');
    if (!(await createUser(e.value, n.value, b.password, ticket))) return err('An account with this email already exists. Sign in instead.', 409, { fields: { email: 'An account with this email already exists.' }, exists: true }); // lost a race: SET NX guarantees one account
    logLogin(req, { email: e.value, name: n.value, method: 'password', ok: true, reason: 'signup', known: true }); userEvent('signup', e.value, n.value); // Login monitor + Events sheet
    const res = NextResponse.json({ ok: true, redirect: '/login?registered=1' }, { status: 201 });
    res.cookies.set('jini_reg', ticket, { httpOnly: true, sameSite: 'lax', secure: new URL(req.url).protocol === 'https:', path: '/', maxAge: 30 * 86400 }); return res; // proves later that THIS browser did the sign-up
  } catch { return err('Could not create the account. Please try again.', 502); }
}
