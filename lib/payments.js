import crypto from 'crypto';
import { cmd } from './redis';
import { getJ, setJ, nowMs } from './trial';
import { track } from './audit';
import { syncPlanSheets } from './sheets';
import { getPlans, clearPlansMemo } from './plans';
import * as rz from './razorpay';
// Payment records, subscriptions and entitlement. Redis keys:
//   pay:rec:<order|subscription id>  what we asked Razorpay to charge (server-fixed amount, plan, price version, buyer)
//   pay:p:<payment id>               one payment (status, refunds)      pay:hist:<email> / pay:all   newest-first payment ids
//   sub:<email>                      the customer's subscription        idx:subs   emails that have one
// Access is granted through the existing acct:<email> record (subscription/plan/subAt), so the desktop app and trial logic are untouched.
export const GRACE = 3 * 864e5, PERIOD_MS = { monthly: 31 * 864e5, yearly: 366 * 864e5 };
const low = (e) => String(e || '').trim().toLowerCase();
export const getSub = (email) => getJ('sub:' + email);
// One calendar month / one calendar year after `fromMs` (31 Jan + 1 month = last day of February, never a skipped month).
export function addPeriod(fromMs, plan) {
  const d = new Date(fromMs), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + (plan === 'yearly' ? 12 : 1));
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return d.getTime();
}
// Customers never see Razorpay's own error text ("Authentication failed" means OUR API keys were rejected, not that the customer is not signed in).
export function customerError(e) {
  if (!(e instanceof rz.RzpError)) return { status: 502, message: 'Could not start the payment. Please try again.' };
  if (e.code === 'RZP_AUTH' || e.code === 'RZP_CONFIG') return { status: 503, message: 'Online payments are temporarily unavailable. Please try again later or contact support.' };
  if (e.code === 'RZP_NET') return { status: 502, message: 'Could not reach the payment provider. Please try again in a moment.' };
  if (e.code === 'RZP_REQUEST') return { status: 502, message: 'The payment provider could not start this payment. Please try again, or contact support if it keeps happening.' };
  return { status: e.status || 400, message: e.message }; // our own rules, e.g. "You already have an active subscription."
}
// What the ADMIN sees: the real reason and what to do about it.
export function adminError(e) {
  if (!(e instanceof rz.RzpError)) return 'Unexpected error while contacting Razorpay.';
  if (e.code === 'RZP_AUTH') return 'Razorpay rejected the API keys ("' + (e.detail || 'Authentication failed') + '"). RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be a matching pair from the same Razorpay account and the same mode (Test or Live). If you regenerated the keys, update BOTH in Vercel and redeploy.';
  if (e.code === 'RZP_REQUEST') return 'Razorpay refused the request: ' + (e.detail || e.message) + '. (If this mentions Subscriptions, enable that feature in your Razorpay dashboard.)';
  return e.message;
}
const HEALTH = 'pay:health';
export async function noteRzpError(e) { if (e instanceof rz.RzpError && e.code) await cmd(['SET', HEALTH, JSON.stringify({ t: nowMs(), code: e.code, message: adminError(e), mode: rz.rzpMode() }), 'EX', String(7 * 86400)]).catch(() => {}); }
export const clearRzpHealth = () => cmd(['DEL', HEALTH]).catch(() => {});
export const getRzpHealth = async () => { try { const v = await cmd(['GET', HEALTH]); return v ? JSON.parse(v) : null; } catch { return null; } };
const saveSub = async (s) => { s.updatedAt = nowMs(); await setJ('sub:' + s.email, s); await cmd(['SADD', 'idx:subs', s.email]); };
export function hasAccess(s, now = nowMs()) {
  if (!s) return false; if (s.kind === 'lifetime') return s.status === 'active';
  if (s.kind === 'prepaid') return s.status === 'active' && !!s.currentEnd && s.currentEnd > now; // one-time prepaid month/year: ends exactly at currentEnd, no grace, no automatic renewal
  return ['active', 'cancelling', 'halted'].includes(s.status) && !!s.currentEnd && s.currentEnd + GRACE > now; // GRACE covers a renewal that is a few hours late
}
// Brings acct.subscription in line with the Razorpay subscription: grants on payment, removes on expiry/cancel/refund.
// Subscriptions an admin granted by hand (no subSource) are never touched here.
export async function syncEntitlement(a) {
  if (!a || !a.email) return a; let s; try { s = await getSub(a.email); } catch { return a; } if (!s) return a;
  const on = hasAccess(s), end = s.kind === 'lifetime' ? null : s.currentEnd; let ch = false;
  if (!on && s.kind === 'prepaid' && s.status === 'active') { s.status = 'expired'; await saveSub(s); } // the period has ended: remember it so the app and website can ask for a renewal
  if (on) {
    if (a.subscription !== 'active') { Object.assign(a, { subscription: 'active', plan: s.plan, subAt: s.startedAt || nowMs(), subEnd: end, subSource: 'razorpay' }); ch = true; }
    else if (a.subSource === 'razorpay' && ((a.subEnd ?? null) !== (end ?? null) || a.plan !== s.plan)) { Object.assign(a, { subEnd: end, plan: s.plan }); ch = true; }
  } else if (a.subscription === 'active' && a.subSource === 'razorpay') { Object.assign(a, { subscription: 'none', plan: '', subEnd: null }); ch = true; }
  if (ch) { await setJ('acct:' + a.email, a); track(syncPlanSheets()); } return a;
}
export const applyNow = async (email) => { const a = await getJ('acct:' + email); return a ? syncEntitlement(a) : null; };
async function recordPayment(p) {
  const k = 'pay:p:' + p.id, old = await getJ(k), rec = { ...(old || {}), ...p, refunds: old?.refunds || p.refunds || [], createdAt: old?.createdAt || nowMs(), mode: rz.rzpMode() };
  if (old && ['refunded', 'partially_refunded'].includes(old.status) && p.status === 'captured') rec.status = old.status; // a late event must not undo a refund
  await setJ(k, rec);
  if (!old) { for (const [l, n] of [['pay:hist:' + p.email, 200], ['pay:all', 5000]]) { await cmd(['LPUSH', l, p.id]); await cmd(['LTRIM', l, 0, n - 1]); } }
  return rec;
}
// ---- Razorpay Plan for the CURRENT price version (a price change = a new version = a new Razorpay Plan; old plans stay for old customers)
export async function ensureRzpPlan(k) {
  const mode = rz.rzpMode(), lock = 'lock:rzpplan:' + k;
  for (let i = 0; i < 20; i++) { // short lock so two buyers do not create duplicate plans
    const cfg = await getPlans({ fresh: true }), p = cfg.plans[k], v = p.versions.find((x) => x.v === p.priceVersion);
    if (!v || !p.amountMinor) throw new rz.RzpError('This plan has no price yet.', 409);
    v.rzpPlanIds = v.rzpPlanIds || {}; if (v.rzpPlanIds[mode]) return v.rzpPlanIds[mode];
    if ((await cmd(['SET', lock, '1', 'NX', 'EX', '20'])) !== 'OK') { await new Promise((r) => setTimeout(r, 300)); continue; }
    try {
      const made = await rz.createPlan({ period: k === 'yearly' ? 'yearly' : 'monthly', interval: 1, item: { name: `${p.name} (v${v.v})`.slice(0, 100), amount: v.amountMinor, currency: v.currency || 'INR', description: `JINI ${k} price version ${v.v}` }, notes: { plan: k, priceVersion: String(v.v) } });
      const fresh = await getPlans({ fresh: true }), fv = fresh.plans[k].versions.find((x) => x.v === v.v); fv.rzpPlanIds = { ...(fv.rzpPlanIds || {}), [mode]: made.id }; if (mode === 'test' || !fv.rzpPlanId) fv.rzpPlanId = fv.rzpPlanId || made.id;
      await cmd(['SET', 'plans:config', JSON.stringify(fresh)]); clearPlansMemo(); return made.id;
    } finally { await cmd(['DEL', lock]).catch(() => {}); }
  }
  throw new rz.RzpError('Please try again in a moment.', 429);
}
export async function createCheckout(user, k, cfg) {
  // Monthly, Yearly and Lifetime are all ONE-TIME payments (Razorpay Orders). The amount is the admin-configured price at this moment.
  const p = cfg.plans[k], notes = { email: user.email, plan: k, priceVersion: String(p.priceVersion) }, now = nowMs(), rid = crypto.randomBytes(8).toString('hex');
  const o = await rz.createOrder({ amount: p.amountMinor, currency: p.currency || 'INR', receipt: 'jini_' + rid, notes });
  await setJ('pay:rec:' + o.id, { id: o.id, kind: 'order', email: user.email, plan: k, priceVersion: p.priceVersion, amountMinor: p.amountMinor, currency: p.currency || 'INR', status: 'created', createdAt: now, mode: rz.rzpMode() });
  return { kind: 'order', keyId: rz.publicKeyId(), orderId: o.id, amount: p.amountMinor, currency: p.currency || 'INR', name: 'JINI AI', description: p.name, prefill: { email: user.email, name: user.name } };
}
// ---- Marking things paid. Both are idempotent: the browser callback and the webhook can both arrive, in either order.
export async function markOrderPaid(rec, pay) {
  if (!rec || rec.kind !== 'order') return { ok: false };
  const kind = rec.plan === 'lifetime' ? 'lifetime' : 'prepaid';
  if (pay.amount != null && pay.amount !== rec.amountMinor) { await recordPayment({ id: pay.id, email: rec.email, plan: rec.plan, kind, orderId: rec.id, amountMinor: pay.amount, currency: pay.currency || rec.currency, status: 'amount_mismatch', priceVersion: rec.priceVersion }); return { ok: false, error: 'Amount mismatch.' }; }
  await recordPayment({ id: pay.id, email: rec.email, plan: rec.plan, kind, orderId: rec.id, amountMinor: rec.amountMinor, currency: rec.currency, status: 'captured', method: pay.method || '', priceVersion: rec.priceVersion });
  // The browser callback and the webhook both arrive: whichever comes first applies the payment, the other changes nothing (no double period).
  if ((await cmd(['SET', 'pay:applied:' + pay.id, '1', 'NX'])) === 'OK') {
    try {
      const cur = await getSub(rec.email), now = nowMs();
      if (rec.plan === 'lifetime') await saveSub({ email: rec.email, plan: 'lifetime', kind: 'lifetime', status: 'active', priceVersion: rec.priceVersion, amountMinor: rec.amountMinor, currency: rec.currency, startedAt: now, currentEnd: null, paymentId: pay.id, lastPaymentId: pay.id });
      else if (!(cur && cur.kind === 'lifetime' && cur.status === 'active')) { // (an existing lifetime customer keeps lifetime; the stray payment stays on record so it can be refunded)
        const live = cur && cur.kind === 'prepaid' && hasAccess(cur, now), base = live ? Math.max(cur.currentEnd, now) : now; // renewing early adds a month/year to what is left; renewing after expiry starts from today
        await saveSub({ email: rec.email, plan: rec.plan, kind: 'prepaid', status: 'active', priceVersion: rec.priceVersion, amountMinor: rec.amountMinor, currency: rec.currency, startedAt: live ? cur.startedAt || now : now, currentEnd: addPeriod(base, rec.plan), lastPaymentId: pay.id, periods: (cur?.periods || 0) + 1 });
      }
    } catch (e) { await cmd(['DEL', 'pay:applied:' + pay.id]).catch(() => {}); throw e; }
  }
  if (rec.status !== 'paid') await setJ('pay:rec:' + rec.id, { ...rec, status: 'paid', paymentId: pay.id }); await applyNow(rec.email); return { ok: true };
}
export async function markSubscriptionActive(rec, subEntity, pay) {
  if (!rec || rec.kind !== 'subscription') return { ok: false };
  const cur = await getSub(rec.email), same = cur && cur.rzpSubscriptionId === rec.id;
  if (pay) await recordPayment({ id: pay.id, email: rec.email, plan: rec.plan, kind: 'recurring', subscriptionId: rec.id, orderId: pay.order_id || '', amountMinor: pay.amount ?? rec.amountMinor, currency: pay.currency || rec.currency, status: 'captured', method: pay.method || '', priceVersion: rec.priceVersion });
  if (same && ['cancelled', 'refunded', 'completed'].includes(cur.status)) return { ok: true, ignored: true }; // a finished subscription is never revived by a late event
  const end = subEntity?.current_end ? subEntity.current_end * 1000 : same && cur.currentEnd ? cur.currentEnd : nowMs() + PERIOD_MS[rec.plan];
  await saveSub({ ...(same ? cur : {}), email: rec.email, plan: rec.plan, kind: 'recurring', status: same && cur.status === 'cancelling' ? 'cancelling' : 'active', priceVersion: rec.priceVersion, amountMinor: rec.amountMinor, currency: rec.currency, rzpSubscriptionId: rec.id, rzpPlanId: rec.rzpPlanId, startedAt: same ? cur.startedAt : nowMs(), currentEnd: Math.max(end, same ? cur.currentEnd || 0 : 0) });
  if (rec.status !== 'paid') await setJ('pay:rec:' + rec.id, { ...rec, status: 'paid' }); await applyNow(rec.email); return { ok: true };
}
async function setStatus(subId, status, email) { const s = await getSub(email); if (!s || s.rzpSubscriptionId !== subId) return; s.status = status; await saveSub(s); await applyNow(email); }
async function onRefund(ref) {
  const pay = await getJ('pay:p:' + ref.payment_id); if (!pay) return;
  const list = (pay.refunds || []).filter((r) => r.id !== ref.id); list.push({ id: ref.id, amountMinor: ref.amount, status: ref.status || 'processed', at: nowMs() });
  const total = list.filter((r) => r.status !== 'failed').reduce((n, r) => n + r.amountMinor, 0); pay.refunds = list; pay.status = total >= pay.amountMinor ? 'refunded' : total > 0 ? 'partially_refunded' : pay.status; await setJ('pay:p:' + pay.id, pay);
  if (pay.status === 'refunded') await revokeFor(pay);
}
// Exact inverse of addPeriod.
export function subPeriod(fromMs, plan) {
  const d = new Date(fromMs), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - (plan === 'yearly' ? 12 : 1));
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return d.getTime();
}
// A fully refunded payment ends the access THAT PAYMENT bought, once (a refund event can arrive twice: the admin action and Razorpay's webhook).
// For a prepaid plan this removes only that month/year, so earlier paid time that is still left stays.
async function revokeFor(pay) {
  const rec = await getJ('pay:p:' + pay.id); if (rec?.accessHandled) return; const s = await getSub(pay.email); if (!s) return; let touched = false;
  if (s.kind === 'prepaid') {
    if (pay.kind === 'prepaid' && (await cmd(['GET', 'pay:applied:' + pay.id]))) { s.currentEnd = subPeriod(s.currentEnd, pay.plan); s.periods = Math.max(0, (s.periods || 1) - 1); if (s.currentEnd <= nowMs()) s.status = 'refunded'; await saveSub(s); touched = true; }
  } else if (s.kind === 'lifetime' ? s.paymentId === pay.id : s.rzpSubscriptionId === pay.subscriptionId) {
    if (s.kind === 'recurring' && s.status !== 'cancelled') { try { await rz.cancelSubscription(s.rzpSubscriptionId, false); } catch { /* already cancelled or unreachable: access is revoked regardless */ } }
    s.status = 'refunded'; await saveSub(s); touched = true;
  }
  if (touched) { await setJ('pay:p:' + pay.id, { ...(rec || pay), accessHandled: true }); await applyNow(pay.email); }
}
// ---- Webhook events
export async function handleEvent(evt) {
  const P = evt?.payload || {}, pay = P.payment?.entity, sub = P.subscription?.entity, order = P.order?.entity, ref = P.refund?.entity, rec = async (id) => (id ? getJ('pay:rec:' + id) : null);
  switch (evt?.event) {
    case 'payment.captured': case 'order.paid': { const o = pay?.order_id || order?.id, r = await rec(o); if (r && pay) await markOrderPaid(r, pay); break; } // subscription charges arrive as subscription.charged
    case 'payment.failed': { const r = await rec(pay?.order_id); if (r && pay) await recordPayment({ id: pay.id, email: r.email, plan: r.plan, kind: r.plan === 'lifetime' ? 'lifetime' : 'prepaid', orderId: r.id, amountMinor: r.amountMinor, currency: r.currency, status: 'failed', method: pay.method || '', error: String(pay.error_description || '').slice(0, 200), priceVersion: r.priceVersion }); break; }
    case 'subscription.activated': case 'subscription.charged': { const r = await rec(sub?.id); if (r) await markSubscriptionActive(r, sub, evt.event === 'subscription.charged' ? pay : null); break; }
    case 'subscription.halted': case 'subscription.paused': case 'subscription.cancelled': case 'subscription.completed': case 'subscription.resumed': {
      const r = await rec(sub?.id); if (r) await setStatus(sub.id, { halted: 'halted', paused: 'paused', cancelled: 'cancelled', completed: 'completed', resumed: 'active' }[evt.event.split('.')[1]], r.email); break; }
    case 'refund.created': case 'refund.processed': if (ref) await onRefund(ref); break;
    default: break; // other events are acknowledged and ignored
  }
}
// ---- Cancel / refund (admin or customer)
export async function cancelFor(email, atCycleEnd) {
  const s = await getSub(email); if (!s || s.kind !== 'recurring' || !hasAccess(s)) throw new rz.RzpError('There is no active recurring subscription to cancel.', 409);
  await rz.cancelSubscription(s.rzpSubscriptionId, atCycleEnd); s.status = atCycleEnd ? 'cancelling' : 'cancelled'; s.cancelledAt = nowMs(); await saveSub(s); await applyNow(email); return s;
}
export async function refundFor(paymentId, amountMinor, revoke = true) {
  const pay = await getJ('pay:p:' + paymentId); if (!pay) throw new rz.RzpError('Payment not found.', 404); if (pay.status !== 'captured' && pay.status !== 'partially_refunded') throw new rz.RzpError('Only captured payments can be refunded.', 409);
  const done = (pay.refunds || []).filter((r) => r.status !== 'failed').reduce((n, r) => n + r.amountMinor, 0), left = pay.amountMinor - done, amt = amountMinor || left;
  if (!Number.isInteger(amt) || amt <= 0 || amt > left) throw new rz.RzpError(`Refund must be between ₹0.01 and ₹${left / 100}.`, 400);
  const r = await rz.refundPayment(pay.id, { amount: amt, speed: 'normal', notes: { by: 'admin' } });
  if (!revoke) await setJ('pay:p:' + pay.id, { ...pay, accessHandled: true }); // the admin chose to refund the money but keep the customer's access
  await onRefund({ id: r.id, payment_id: pay.id, amount: amt, status: r.status === 'failed' ? 'failed' : 'processed' });
  return r;
}
