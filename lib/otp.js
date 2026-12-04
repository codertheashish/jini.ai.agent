import crypto from 'crypto';
import { cmd } from './redis';
import { hit } from './trial';
import { sendMail } from './mailer';
// One-time email codes. Everything is decided on the server:
//  * a code is 6 digits, stored only as an HMAC (never in plain text), valid for 5 minutes, and usable ONCE
//  * a code only works together with the secret "challenge" token handed to the browser that asked for it
//  * 5 wrong tries burn the code; resend has a cooldown, an hourly cap per address and a per-IP cap
export const OTP_TTL = 300, MAX_TRIES = 5; // 5 minutes, 5 wrong tries
const num = (k, d, lo, hi) => { const n = Number(process.env[k]); return Number.isFinite(n) && process.env[k] !== undefined && process.env[k] !== '' ? Math.min(hi, Math.max(lo, n)) : d; };
export const cooldown = () => num('OTP_COOLDOWN_SECONDS', 60, 0, 600), hourly = () => num('OTP_HOURLY_LIMIT', 6, 1, 1000), perIp = () => num('OTP_IP_HOURLY_LIMIT', 30, 1, 10000);
const sec = () => process.env.SESSION_SECRET || '', hm = (s) => crypto.createHmac('sha256', sec()).update('otp:' + s).digest('hex'), sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const eq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const K = (p, e) => `otp:${p}:${e}`, KN = (p, e) => `otpn:${p}:${e}`, KC = (p, e) => `otpch:${p}:${e}`, KD = (p, e) => `otpcd:${p}:${e}`;
const TEXT = { login: ['Your JINI sign-in code', 'Use this code to sign in to JINI.'] };
export const PURPOSES = Object.keys(TEXT);
// Creates and emails a fresh code (replacing any earlier one). deliver:false does everything except sending (used so "forgot password" reveals nothing about which emails exist).
export async function issueOtp(email, purpose, ip, { chal, deliver = true } = {}) {
  if (await hit('otpip:' + ip, perIp(), 3600)) return { error: 'RATE' };
  if (await hit(`otph:${purpose}:${email}`, hourly(), 3600)) return { error: 'RATE' };
  if (cooldown() > 0) { if ((await cmd(['SET', KD(purpose, email), '1', 'NX', 'EX', String(cooldown())])) !== 'OK') return { error: 'COOLDOWN', retryAfter: Math.max(1, Number(await cmd(['TTL', KD(purpose, email)])) || cooldown()) }; }
  const known = chal && (await cmd(['GET', KC(purpose, email)])); const ch = known && eq(known, sha(chal)) ? chal : crypto.randomBytes(24).toString('base64url');
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await cmd(['SET', KC(purpose, email), sha(ch), 'EX', '3600']); await cmd(['DEL', KN(purpose, email)]);
  if (!deliver) return { ok: true, chal: ch, retryAfter: cooldown() };
  await cmd(['SET', K(purpose, email), JSON.stringify({ h: hm(purpose + email + code), c: sha(ch), at: Date.now() }), 'EX', String(OTP_TTL)]);
  try { const [subject, lead] = TEXT[purpose]; await sendMail({ to: email, subject, text: `${lead}\n\nYour code: ${code}\n\nIt expires in 5 minutes and works only once. If you did not ask for this, ignore this email; nobody can use it without your password.\n\n— JINI AI`, html: `<div style="font-family:Arial,sans-serif;max-width:480px"><p>${lead}</p><p style="font-size:32px;letter-spacing:8px;font-weight:700;margin:18px 0">${code}</p><p>It expires in 5 minutes and works only once. If you did not ask for this, ignore this email; nobody can use it without your password.</p><p style="color:#666">JINI AI</p></div>` }); }
  catch { await cmd(['DEL', K(purpose, email)]); await cmd(['DEL', KD(purpose, email)]); return { error: 'MAIL' }; }
  return { ok: true, chal: ch, retryAfter: cooldown() };
}
// Checks a code. Success consumes it atomically, so it can never be used twice, not even by two requests at the same moment.
export async function verifyOtp(email, purpose, chal, code) {
  if (!/^\d{6}$/.test(String(code || '')) || !chal || String(chal).length > 100) return { error: 'INVALID' };
  if (!(await challengeValid(email, purpose, chal))) return { error: 'INVALID' }; // guesses without the real challenge token are rejected WITHOUT counting, so a stranger who only knows the email cannot burn the real user's 5 tries
  const n = await cmd(['INCR', KN(purpose, email)]); if (n === 1) await cmd(['EXPIRE', KN(purpose, email), String(OTP_TTL)]);
  if (n > MAX_TRIES) { await cmd(['DEL', K(purpose, email)]); return { error: 'TOO_MANY' }; }
  const raw = await cmd(['GET', K(purpose, email)]); if (!raw) return { error: 'EXPIRED' }; const r = JSON.parse(raw); if (Date.now() - (Number(r.at) || 0) > OTP_TTL * 1000 + 2000) { await cmd(['DEL', K(purpose, email)]); return { error: 'EXPIRED' }; } // age check on the server itself, independent of the database key timeout
  if (Date.now() - (Number(r.at) || 0) > OTP_TTL * 1000 + 2000) { await cmd(['DEL', K(purpose, email)]); return { error: 'EXPIRED' }; } // age check on the server itself, independent of the database's key timeout
  if (!eq(r.c, sha(String(chal))) || !eq(r.h, hm(purpose + email + code))) return { error: 'INVALID', left: MAX_TRIES - n };
  if ((await cmd(['DEL', K(purpose, email)])) !== 1) return { error: 'EXPIRED' }; // someone else consumed it first
  await cmd(['DEL', KN(purpose, email)]); await cmd(['DEL', KC(purpose, email)]); return { ok: true };
}
// A resend is only allowed for the browser that holds the challenge token from the first request.
export async function challengeValid(email, purpose, chal) { const k = await cmd(['GET', KC(purpose, email)]); return !!k && !!chal && eq(k, sha(String(chal))); }
export const otpMessage = (e, extra = {}) => ({ EXPIRED: 'That code has expired or was already used. Request a new one.', INVALID: 'That code is not correct.' + (extra.left != null ? ` ${extra.left} ${extra.left === 1 ? 'try' : 'tries'} left.` : ''), TOO_MANY: 'Too many wrong attempts. Request a new code.', RATE: 'Too many code requests. Please try again later.', COOLDOWN: `Please wait ${extra.retryAfter || cooldown()} seconds before requesting another code.`, MAIL: 'We could not send the email right now. Please try again in a moment.' }[e] || 'Something went wrong.');
