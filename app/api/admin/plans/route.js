import { NextResponse } from 'next/server';
import { guard, bad } from '@/lib/adminapi';
import { cmd } from '@/lib/redis';
import { adminLog } from '@/lib/audit';
import { getPlans, validate, paymentState, clearPlansMemo, fmtMoney } from '@/lib/plans';
import { ensureRzpPlan } from '@/lib/payments';
const out = (cfg) => NextResponse.json({ config: cfg, state: paymentState(cfg) });
export async function GET(req) { const g = await guard(req); if (g) return g; try { return out(await getPlans({ fresh: true })); } catch { return bad('Service unavailable.', 502); } }
// Save plans (status, ON/OFF, text, features, prices). Takes effect on the live Plans page immediately.
export async function PUT(req) {
  const g = await guard(req, true); if (g) return g; const b = await req.json().catch(() => ({}));
  try {
    const prev = await getPlans({ fresh: true }), r = validate(b, prev); if (r.error) return bad(r.error);
    if (r.changes.length && b.confirmPrice !== true) return bad('Price change needs confirmation: ' + r.changes.map((c) => `${c.plan} ${fmtMoney(c.from)} → ${fmtMoney(c.to)}`).join(', '));
    await cmd(['LPUSH', 'plans:history', JSON.stringify({ t: Date.now(), cfg: prev })]); await cmd(['LTRIM', 'plans:history', 0, 49]);
    r.cfg.updatedAt = Date.now(); await cmd(['SET', 'plans:config', JSON.stringify(r.cfg)]); clearPlansMemo();
    await adminLog(req, 'plans.save', '', r.changes.length ? 'price change: ' + r.changes.map((c) => `${c.plan} ${c.from / 100}→${c.to / 100}`).join(', ') : 'plans updated');
    const ps = paymentState(r.cfg); let out2 = r.cfg; // a new recurring price needs a new Razorpay Plan; existing subscribers stay on their old one
    if (ps.envEnabled && ps.keysConfigured) { for (const c of r.changes) if (c.plan !== 'lifetime' && c.to > 0) { try { await ensureRzpPlan(c.plan); } catch { /* retried automatically at the next purchase */ } } out2 = await getPlans({ fresh: true }); }
    return out(out2);
  } catch { return bad('Service unavailable.', 502); }
}
// Payments master switch. Real payments also need PAYMENTS_ENABLED=true on the server; live mode needs a typed confirmation.
export async function POST(req) {
  const g = await guard(req, true); if (g) return g; const b = await req.json().catch(() => ({}));
  if (b.action !== 'payments') return bad('Unknown action.');
  try {
    const cfg = await getPlans({ fresh: true }), on = b.on === true;
    if (on && paymentState(cfg).mode === 'live' && b.confirmText !== 'ENABLE LIVE PAYMENTS') return bad('Live mode: type ENABLE LIVE PAYMENTS to confirm.');
    cfg.payments.on = on; cfg.updatedAt = Date.now(); await cmd(['SET', 'plans:config', JSON.stringify(cfg)]); clearPlansMemo();
    await adminLog(req, on ? 'payments.activate' : 'payments.deactivate', paymentState(cfg).mode); return out(cfg);
  } catch { return bad('Service unavailable.', 502); }
}
