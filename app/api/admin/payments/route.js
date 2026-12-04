import { NextResponse } from 'next/server';
import { guard, bad } from '@/lib/adminapi';
import { cmd } from '@/lib/redis';
import { adminLog } from '@/lib/audit';
import { getPlans, paymentState, fmtMoney } from '@/lib/plans';
import { getSub, hasAccess, refundFor, cancelFor, adminError, noteRzpError, clearRzpHealth, getRzpHealth } from '@/lib/payments';
import * as rz from '@/lib/razorpay';
export async function GET(req) {
  const g = await guard(req); if (g) return g;
  try {
    const q = (new URL(req.url).searchParams.get('q') || '').trim().toLowerCase(), ids = (await cmd(['LRANGE', 'pay:all', 0, 299])) || [], rows = ids.length ? await cmd(['MGET', ...ids.map((i) => 'pay:p:' + i)]) : [];
    const payments = rows.filter(Boolean).map((r) => JSON.parse(r)).filter((p) => !q || p.email.includes(q) || p.id.toLowerCase().includes(q));
    const emails = ((await cmd(['SMEMBERS', 'idx:subs'])) || []).filter((e) => !q || e.includes(q)).slice(0, 300), subs = [];
    for (const e of emails) { const s = await getSub(e); if (s) subs.push({ ...s, active: hasAccess(s) }); }
    const events = ((await cmd(['LRANGE', 'pay:events', 0, 19])) || []).map((x) => JSON.parse(x));
    return NextResponse.json({ state: paymentState(await getPlans({ fresh: true })), payments, subscriptions: subs, events, webhookConfigured: !!process.env.RAZORPAY_WEBHOOK_SECRET, health: await getRzpHealth(), keys: { maskedKeyId: rz.maskedKeyId(), mode: rz.rzpMode(), cleaned: rz.keyHygiene() } });
  } catch { return bad('Service unavailable.', 502); }
}
export async function POST(req) {
  const g = await guard(req, true); if (g) return g; const b = await req.json().catch(() => ({}));
  try {
    if (b.confirm !== true) return bad('Confirmation required.');
    if (b.action === 'check_connection') { try { await rz.checkConnection(); await clearRzpHealth(); return NextResponse.json({ ok: true, message: 'Razorpay accepted your API keys (' + rz.maskedKeyId() + ', ' + rz.rzpMode() + ' mode).' }); } catch (e) { await noteRzpError(e); return bad(adminError(e), 400); } }
    if (b.action === 'refund') {
      const amt = b.amount == null || b.amount === '' ? 0 : Math.round(Number(b.amount) * 100); if (!Number.isFinite(amt) || amt < 0) return bad('Invalid refund amount.');
      const r = await refundFor(String(b.paymentId || ''), amt, b.revoke !== false); await adminLog(req, 'payment.refund', String(b.paymentId), amt ? fmtMoney(amt) : 'full'); return NextResponse.json({ ok: true, refund: r.id });
    }
    if (b.action === 'cancel') { const email = String(b.email || '').toLowerCase(); await cancelFor(email, b.atCycleEnd !== false); await adminLog(req, 'subscription.cancel', email, b.atCycleEnd !== false ? 'at period end' : 'immediately'); return NextResponse.json({ ok: true }); }
    return bad('Unknown action.');
  } catch (e) { await noteRzpError(e); return bad(e.code ? adminError(e) : e.status && e.status < 500 ? e.message : 'Razorpay is not reachable right now.', e.status && e.status < 500 ? e.status : 502); }
}
