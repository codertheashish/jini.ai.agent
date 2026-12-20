import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { revokeAllSessions } from './session';
const url = () => process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const tok = () => process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
export const dbReady = () => !!(url() && tok());
async function cmd(args) {
  const r = await fetch(url(), { method: 'POST', headers: { Authorization: `Bearer ${tok()}` }, body: JSON.stringify(args), cache: 'no-store' });
  if (!r.ok) throw new Error('db'); return (await r.json()).result;
}
// Passwords are stored ONLY as bcrypt hashes (cost 12). The password is first reduced with SHA-256 so long passphrases are never silently truncated (bcrypt only reads 72 bytes).
// Older accounts still have scrypt hashes: they keep working and are upgraded to bcrypt automatically at the next successful sign-in.
const cost = () => Math.min(15, Math.max(4, Number(process.env.BCRYPT_COST) || 12)), pre = (pw) => crypto.createHash('sha256').update(String(pw)).digest('base64');
export function hashPw(pw) { return bcrypt.hashSync(pre(pw), cost()); }
export const needsRehash = (stored) => !String(stored || '').startsWith('$2');
export function checkPw(pw, stored) {
  stored = String(stored || ''); if (stored.startsWith('$2')) { try { return bcrypt.compareSync(pre(pw), stored); } catch { return false; } }
  const [s, h] = stored.split(':'); if (!s || !h) return false; // legacy scrypt
  const a = crypto.scryptSync(pw, s, 64), b = Buffer.from(h, 'hex'); return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const tix = (t) => crypto.createHash('sha256').update('jini-reg-v1:' + String(t)).digest('hex');
export async function createUser(email, name, pw, ticket) { const ok = (await cmd(['SET', 'user:' + email, JSON.stringify({ name, hash: hashPw(pw), verified: false, ...(ticket ? { regHash: tix(ticket) } : {}), at: Date.now() }), 'NX'])) === 'OK'; if (ok) await cmd(['SADD', 'idx:users', email]).catch(() => {}); return ok; }
export async function getUser(email) { const v = await cmd(['GET', 'user:' + email]); return v ? JSON.parse(v) : null; }
export async function upsertGoogle(email, name) { const isNew = (await cmd(['SET', 'user:' + email, JSON.stringify({ name, google: true, at: Date.now() }), 'NX'])) === 'OK'; await cmd(['SADD', 'idx:users', email]).catch(() => {}); return isNew; }
const tries = new Map(); // best-effort limiter (per serverless instance)
export function limited(key) { const t = tries.get(key) || { n: 0, at: Date.now() }; if (Date.now() - t.at > 9e5) { t.n = 0; t.at = Date.now(); } t.n++; tries.set(key, t); return t.n > 8; }

export const saveUser = (email, u) => cmd(['SET', 'user:' + email, JSON.stringify(u)]);
// The real owner of the mailbox has just proved it (Google). Anyone can type any email into the sign-up form (no email check is required), so a password set
// BEFORE this proof is trusted only when this same browser did the sign-up (it holds the registration ticket). Otherwise it may belong to someone who does not own
// the address, so it is removed: the owner is signed in, the other person's password stops working and their sessions end. Older accounts (no "verified" flag) are never touched.
export async function markVerified(email, ticket) {
  const u = await getUser(email); if (!u || u.verified !== false) return u;
  const mine = !!(u.hash && u.regHash && ticket && tix(ticket) === u.regHash), next = { ...u, verified: true, verifiedAt: Date.now() }; delete next.regHash;
  if (u.hash && !mine) { delete next.hash; next.passwordClearedAt = Date.now(); }
  await saveUser(email, next);
  if (u.hash && !mine) await revokeAllSessions(email).catch(() => {});
  return next;
}

// ---- Account lookup
// Finds the account for an email WITHOUT being fooled by capital letters in an old record's key, so the same person is never given a second account.
export async function resolveUser(email) {
  const u = await getUser(email); if (u) return { user: u, email };
  const hit = ((await cmd(['SMEMBERS', 'idx:users']).catch(() => [])) || []).find((m) => typeof m === 'string' && m.toLowerCase() === email && m !== email); // legacy record stored with capitals
  if (!hit) return { user: null, email };
  const old = await getUser(hit); if (!old) return { user: null, email };
  await cmd(['SET', 'user:' + email, JSON.stringify(old), 'NX']); await cmd(['SADD', 'idx:users', email]).catch(() => {}); // copy (never move) to the lowercase key every other part of the site uses
  return { user: (await getUser(email)) || old, email };
}
