import crypto from 'crypto';
import { cmd } from './redis';
import { getJ, setJ, nowMs, hit, activate, deviceIdOf, makeDeviceToken, stateOf } from './trial';
import { isDisabled, track } from './audit';
import { syncPlanSheets } from './sheets';
import { syncEntitlement, getSub, hasAccess } from './payments';
import { noteDevice } from './devicemeta';
// Hidden, automatic desktop activation.
//  1. A signed-in user downloads JINI Desktop from THIS website -> we create a random 256-bit activation token, keep only its HMAC, link it to the
//     account and a download record, and write the token into the installer bytes as they stream to the browser. The token is never shown, logged or returned as JSON.
//  2. On first launch the desktop sends the token + its device hash to /api/device/auto-activate. The token is consumed atomically (single use),
//     then the SAME activate() used everywhere else enforces one device per account and starts the 7-day trial.
// No permanent secret is ever placed in the EXE: the embedded token is per-download, single-use, expiring and revocable.
export const SLOT_PREFIX = '@@JINI_ACTIVATION_SLOT_V1:', SLOT_FILL = 64, SLOT_SUFFIX = '@@';
const SLOT = Buffer.from(SLOT_PREFIX + '#'.repeat(SLOT_FILL) + SLOT_SUFFIX);
const days = () => { const n = Number(process.env.ACTIVATION_TOKEN_DAYS); return Number.isFinite(n) && n >= 1 && n <= 90 ? n : 14; };
const MAX_UNUSED = 5, sec = () => process.env.SESSION_SECRET || '';
export const tokenHash = (t) => crypto.createHmac('sha256', sec()).update('dltok:' + t).digest('hex');
const ip = (req) => (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
export const legacyManual = async () => process.env.LEGACY_MANUAL_ACTIVATION === '1' || (await cmd(['GET', 'cfg:legacy_activation']).catch(() => null)) === '1';

// ---- 1. download time
export async function issueDownload(email, os, req) {
  const id = crypto.randomBytes(9).toString('hex'), token = crypto.randomBytes(32).toString('base64url'), th = tokenHash(token), now = nowMs(), exp = now + days() * 864e5;
  const rec = { id, email, os, at: now, exp, status: 'issued', th, stamped: null, ip: ip(req), ua: String(req.headers.get('user-agent') || '').slice(0, 160) };
  await setJ('dl:' + id, rec); await cmd(['SET', 'dltok:' + th, id, 'EX', String(days() * 86400 + 86400)]);
  await cmd(['SADD', 'idx:dlusers', email]).catch(() => {}); // everyone who ever downloaded: lets the Admin panel list people who downloaded but never launched
  for (const l of ['dl:user:' + email, 'idx:dl']) { await cmd(['LPUSH', l, id]); await cmd(['LTRIM', l, 0, l === 'idx:dl' ? 2999 : 49]); }
  track(syncPlanSheets()); // the Google Sheet lists this person under "Downloaded - Not Activated" until they launch the app
  // keep at most MAX_UNUSED live tokens per account: the oldest are revoked
  const live = []; for (const x of (await cmd(['LRANGE', 'dl:user:' + email, 0, 49])) || []) { const r = x === id ? rec : await getJ('dl:' + x); if (r && r.status === 'issued' && r.exp > now) live.push(r); }
  for (const r of live.slice(MAX_UNUSED)) await revoke(r.id, 'superseded');
  return { token, rec };
}
export async function markStamped(id, found) { const r = await getJ('dl:' + id); if (r) { r.stamped = !!found; await setJ('dl:' + id, r); } }
// Streams an installer and writes the token into the reserved slot (same length, so the file size never changes). The slot may straddle chunk boundaries.
export function stampTransform(token, onDone) {
  const repl = Buffer.from(SLOT_PREFIX + token.padEnd(SLOT_FILL, '.') + SLOT_SUFFIX); let carry = Buffer.alloc(0), found = false;
  return new TransformStream({
    transform(chunk, ctl) {
      const buf = carry.length ? Buffer.concat([carry, Buffer.from(chunk)]) : Buffer.from(chunk);
      if (!found) { const i = buf.indexOf(SLOT); if (i >= 0) { repl.copy(buf, i); found = true; } }
      if (found) { ctl.enqueue(buf); carry = Buffer.alloc(0); return; }
      const keep = Math.min(SLOT.length - 1, buf.length); if (buf.length > keep) ctl.enqueue(buf.subarray(0, buf.length - keep)); carry = Buffer.from(buf.subarray(buf.length - keep));
    },
    async flush(ctl) { if (carry.length) ctl.enqueue(carry); await onDone?.(found); },
  });
}
export async function revoke(id, reason = 'revoked') {
  const r = await getJ('dl:' + id); if (!r) return null; if (r.th) await cmd(['DEL', 'dltok:' + r.th]);
  if (r.status === 'issued') { r.status = reason === 'superseded' ? 'superseded' : 'revoked'; r.endedAt = nowMs(); await setJ('dl:' + id, r); } return r;
}

// ---- 2. first launch
const MSG = { ACCOUNT_ON_OTHER_DEVICE: 'This account is already activated on another device.', DEVICE_BELONGS_TO_OTHER: 'This device is registered to another account.' };
export async function redeem(req, b) {
  const token = String(b.token || ''), h = String(b.deviceHash || '').toLowerCase(), who = ip(req);
  if (!/^[A-Za-z0-9_-]{43}$/.test(token) || !/^[0-9a-f]{64}$/.test(h)) return { status: 400, error: 'Invalid request.', code: 'BAD_REQUEST' };
  if (await hit('rl:aact:' + who, 20, 3600)) return { status: 429, error: 'Too many attempts. Try again later.', code: 'RATE' };
  const th = tokenHash(token), id = await cmd(['GETDEL', 'dltok:' + th]); // atomic: only ONE request can ever get the id, so a token cannot be used twice, even concurrently
  if (!id) return { status: 401, error: 'This activation link is invalid, already used or expired. Download JINI again from the website.', code: 'INVALID_TOKEN' };
  const rec = await getJ('dl:' + id); const end = async (status, reason) => { rec.status = status; rec.reason = reason; rec.endedAt = nowMs(); rec.attemptIp = who; await setJ('dl:' + id, rec); };
  if (!rec || rec.status !== 'issued' || rec.th !== th) return { status: 401, error: 'This activation link is invalid, already used or expired. Download JINI again from the website.', code: 'INVALID_TOKEN' };
  if (nowMs() > rec.exp) { await end('expired', 'expired'); return { status: 401, error: 'This download has expired. Download JINI again from the website.', code: 'EXPIRED' }; }
  try {
    if (await isDisabled(rec.email)) { await end('rejected', 'account_deactivated'); return { status: 403, error: 'This account has been deactivated. Please contact support.', code: 'DISABLED' }; }
    const r = await activate(rec.email, deviceIdOf(h), { paid: hasAccess(await getSub(rec.email)) }); // decided on the SERVER from verified payment records, never from anything the app or browser says
    if (r.busy) { await cmd(['SET', 'dltok:' + th, id, 'EX', '3600']); return { status: 429, error: 'Another activation is in progress. Try again in a moment.', code: 'BUSY' }; } // nothing happened: give the token back
    if (r.error) { await end('rejected', r.error); return { status: 409, error: MSG[r.error] + ' Ask support to transfer it.', code: r.error }; }
    const info = { name: String(b.deviceName || '').replace(/[<>\u0000-\u001f]/g, '').slice(0, 60), os: String(b.os || '').replace(/[<>\u0000-\u001f]/g, '').slice(0, 40), appVersion: String(b.appVersion || '').replace(/[<>\u0000-\u001f]/g, '').slice(0, 20) };
    await noteDevice(deviceIdOf(h), info, { activated: true, via: 'token' }).catch(() => {}); // real device name, platform and app version for the Admin panel
    Object.assign(rec, { status: 'activated', activatedAt: nowMs(), deviceId: deviceIdOf(h), device: info, activationIp: who, outcome: r.denied ? 'trial_denied' : r.restored ? 'restored' : r.paid ? 'paid_activated' : 'trial_started' }); await setJ('dl:' + id, rec);
    const trial = stateOf(await syncEntitlement(r.acct)); track(syncPlanSheets());
    return { status: 200, body: { ok: true, deviceToken: makeDeviceToken(deviceIdOf(h)), trial, message: r.denied ? 'This device has already used its free trial, so no new trial was started.' : r.restored ? 'Welcome back. Your existing status was restored.' : r.paid ? 'Activated. Your paid plan is active on this device.' : 'Activated. Your 7-day free trial has started.' } };
  } catch { try { if (rec.status === 'issued') await cmd(['SET', 'dltok:' + th, id, 'EX', '3600']); } catch {} return { status: 502, error: 'Service unavailable. Try again.', code: 'UNAVAILABLE' }; } // a server error must not burn a good token
}
// ---- admin
export async function listActivations(q = '', status = '') {
  const ids = (await cmd(['LRANGE', 'idx:dl', 0, 399])) || [], rows = ids.length ? await cmd(['MGET', ...ids.map((i) => 'dl:' + i)]) : [], now = nowMs();
  return rows.filter(Boolean).map((r) => JSON.parse(r)).map((r) => ({ ...r, th: undefined, status: r.status === 'issued' && r.exp < now ? 'expired' : r.status })).filter((r) => (!q || r.email.includes(q.toLowerCase()) || r.id.includes(q)) && (!status || r.status === status));
}
