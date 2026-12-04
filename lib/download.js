import crypto from 'crypto';
import { cmd } from './redis';
import { getJ, stateOf, nowMs } from './trial';
import { getSub, hasAccess, syncEntitlement } from './payments';
// Who may download the installer, and the short-lived grants that prove it. Nothing here trusts the browser:
// the plan the user "selected" is only a request; the answer comes from the account's trial/subscription records.
export const GRANT_TTL = 600; // seconds
export const PLAN_CHOICES = ['trial', 'monthly', 'yearly', 'lifetime'];
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
// What this account is entitled to right now.
export async function entitlement(email) {
  const a = await syncEntitlement(await getJ('acct:' + email)), s = await getSub(email), now = nowMs();
  if (s && hasAccess(s, now)) return { type: 'paid', plan: s.plan, kind: s.kind, end: s.kind === 'lifetime' ? null : s.currentEnd, source: 'razorpay' };
  if (a && a.subscription === 'active') return { type: 'paid', plan: a.plan || '', kind: 'manual', end: a.subEnd || null, source: 'manual' }; // granted by hand in Admin
  const expired = s && s.kind === 'prepaid' && (s.status === 'expired' || (s.status === 'active' && !hasAccess(s, now))) ? { plan: s.plan, end: s.currentEnd } : null; // ended, whether or not the account has activated yet
  if (!a) return { type: 'none', trial: 'new', expired };
  if (a.status === 'trial_denied') return { type: 'none', trial: 'denied', expired };
  return stateOf(a, now).state === 'trial_active' ? { type: 'trial', trial: 'active', end: a.expiry, expired } : { type: 'none', trial: 'used', expired };
}
const owns = (e, plan) => e.type === 'paid' && (e.kind === 'lifetime' || e.kind === 'manual' || e.plan === plan);
// { ok:true } or { ok:false, status, error }
export async function authorizeDownload(email, plan) {
  if (!PLAN_CHOICES.includes(plan)) return { ok: false, status: 400, error: 'Choose a plan.' };
  const e = await entitlement(email);
  if (plan === 'trial') {
    if (e.type === 'paid') return { ok: false, status: 409, error: 'You already have a paid plan. Choose it to download.' };
    if (e.type === 'trial' || e.trial === 'new') return { ok: true, entitlement: e };
    if (e.trial === 'denied') return { ok: false, status: 409, error: 'A free trial was already used on this computer. Please choose a paid plan.' };
    return { ok: false, status: 409, error: 'Your free trial has ended. Please choose a plan to continue.' };
  }
  if (owns(e, plan)) return { ok: true, entitlement: e };
  return { ok: false, status: 402, error: e.expired ? `Your ${e.expired.plan} plan has expired. Please renew to download.` : 'Payment is required for this plan.' };
}
export async function issueGrant(email, os, plan) {
  const id = crypto.randomBytes(32).toString('base64url');
  await cmd(['SET', 'dlgrant:' + sha(id), JSON.stringify({ email, os, plan, at: nowMs() }), 'EX', String(GRANT_TTL)]); return id;
}
// Read without using it up (so a failed upstream fetch does not waste the grant).
export async function peekGrant(id, email, os) {
  if (!id || id.length > 100) return null; const raw = await cmd(['GET', 'dlgrant:' + sha(id)]); if (!raw) return null;
  const g = JSON.parse(raw); return g.email === email && g.os === os ? g : null; // bound to the signed-in user and the platform
}
export async function spendGrant(id) { return (await cmd(['DEL', 'dlgrant:' + sha(id)])) === 1; } // single use: only one request can win
