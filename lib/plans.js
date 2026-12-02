import { cmd, dbReady } from './redis';
import site from '@/content/site.json';
import { keyModeOk } from './razorpay';
// Plan catalogue controlled from Admin. Stored in Redis (plans:config). With nothing saved, plans mirror content/site.json:
// everything "Coming Soon", no prices, payments OFF. Prices are versioned: every price change adds a new version, so
// customers who already subscribed keep the version (amount) they bought, and new customers get the latest one.
export const KEYS = ['monthly', 'yearly', 'lifetime'];
const META = { monthly: { name: 'Monthly Plan', desc: 'Pay month by month.', period: 'month' }, yearly: { name: 'Yearly Plan', desc: 'Pay once a year.', period: 'year' }, lifetime: { name: 'Lifetime Access', desc: 'A one-time purchase. Details will be shared at launch.', period: null } };
export const PERIOD = Object.fromEntries(KEYS.map((k) => [k, META[k].period]));
export const defaultPlan = (k) => { const s = (site.plans || {})[k] || {}; return { enabled: true, status: s.status === 'available' ? 'available' : 'coming_soon', name: META[k].name, desc: META[k].desc, features: [], priceLabel: s.price || '', payUrl: s.payUrl || '', showButton: true, currency: 'INR', amountMinor: 0, priceVersion: 0, versions: [] }; };
export const defaults = () => ({ payments: { on: false }, plans: Object.fromEntries(KEYS.map((k) => [k, defaultPlan(k)])), updatedAt: 0 });
export function normalise(raw) {
  const d = defaults(); if (!raw || typeof raw !== 'object') return d;
  d.payments.on = raw.payments?.on === true; d.updatedAt = raw.updatedAt || 0;
  for (const k of KEYS) d.plans[k] = { ...d.plans[k], ...(raw.plans?.[k] || {}) };
  return d;
}
let memo = { at: 0, cfg: null };
export const clearPlansMemo = () => { memo = { at: 0, cfg: null }; };
export async function getPlans({ fresh = false } = {}) {
  if (!dbReady()) return defaults();
  if (!fresh && memo.cfg && Date.now() - memo.at < 4000) return memo.cfg;
  try { const v = await cmd(['GET', 'plans:config']); const cfg = normalise(v ? JSON.parse(v) : null); memo = { at: Date.now(), cfg }; return cfg; } catch { return defaults(); }
}
export const fmtMoney = (minor, cur = 'INR') => { const n = minor / 100, s = Number.isInteger(n) ? String(n) : n.toFixed(2); return (cur === 'INR' ? '₹' : cur + ' ') + Number(s).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }); };
export const priceText = (p, k) => (p.amountMinor > 0 ? fmtMoney(p.amountMinor, p.currency) + (PERIOD[k] ? ` / ${PERIOD[k]}` : ' one-time') : p.priceLabel || '');
// Is real payment possible? Needs ALL of: PAYMENTS_ENABLED=true (server env), Admin payments switch ON, Razorpay keys present.
export function paymentState(cfg) {
  const envEnabled = process.env.PAYMENTS_ENABLED === 'true', mode = process.env.RAZORPAY_MODE === 'live' ? 'live' : 'test', keysConfigured = !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET), adminOn = !!cfg.payments.on;
  const blockers = []; if (!envEnabled) blockers.push('PAYMENTS_ENABLED is not "true" on the server'); if (!adminOn) blockers.push('Payments switch is OFF in Admin'); if (!keysConfigured) blockers.push('Razorpay keys are not set'); if (keysConfigured && !keyModeOk()) blockers.push('Razorpay key type does not match RAZORPAY_MODE');
  return { envEnabled, adminOn, mode, keysConfigured, active: blockers.length === 0, blockers };
}
export const planPurchasable = (cfg, k) => { const p = cfg.plans[k]; return !!p && p.enabled && p.status === 'available' && p.amountMinor > 0 && paymentState(cfg).active; };
// Validates an admin save. Server-computed price versions: the client can never write or alter version history.
export function validate(input, prev) {
  const next = JSON.parse(JSON.stringify(prev)), changes = [];
  for (const k of KEYS) {
    const i = (input.plans || {})[k]; if (!i || typeof i !== 'object') return { error: `Missing plan: ${k}` };
    const p = next.plans[k], name = String(i.name ?? '').trim().slice(0, 60), desc = String(i.desc ?? '').trim().slice(0, 300), payUrl = String(i.payUrl ?? '').trim();
    if (!name) return { error: `${k}: plan name is required.` }; if (!['coming_soon', 'available'].includes(i.status)) return { error: `${k}: status must be Coming Soon or Available.` };
    if (payUrl && !/^https:\/\/\S+$/i.test(payUrl)) return { error: `${k}: external payment link must start with https://` };
    const feats = Array.isArray(i.features) ? i.features.map((f) => String(f).trim().slice(0, 120)).filter(Boolean) : []; if (feats.length > 12) return { error: `${k}: up to 12 features.` };
    let minor = 0; if (i.price !== '' && i.price != null) { const n = Number(i.price); if (!Number.isFinite(n) || n < 0 || n > 10000000 || Math.round(n * 100) / 100 !== n) return { error: `${k}: price must be a number up to 2 decimals (rupees), between 0 and 10,000,000.` }; minor = Math.round(n * 100); }
    if (minor !== p.amountMinor) { changes.push({ plan: k, from: p.amountMinor, to: minor }); if (minor > 0) { p.priceVersion = (p.versions.at(-1)?.v || 0) + 1; p.versions = [...p.versions, { v: p.priceVersion, amountMinor: minor, currency: 'INR', at: Date.now(), rzpPlanId: null, rzpPlanIds: {} }].slice(-50); } p.amountMinor = minor; }
    Object.assign(p, { enabled: i.enabled !== false, status: i.status, name, desc, features: feats, priceLabel: String(i.priceLabel ?? '').trim().slice(0, 40), payUrl, showButton: i.showButton !== false });
  }
  return { cfg: next, changes };
}
