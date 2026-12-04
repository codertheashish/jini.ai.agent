import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/session';
import { dbReady, cmd } from '@/lib/redis';
import { getJ } from '@/lib/trial';
import { getSub, hasAccess } from '@/lib/payments';
// The signed-in customer's own subscription and payment history.
export async function GET() {
  const u = await currentUser(); if (!u) return NextResponse.json({ error: 'Sign in' }, { status: 401 }); if (!dbReady()) return NextResponse.json({ subscription: null, payments: [] });
  try {
    const s = await getSub(u.email), ids = (await cmd(['LRANGE', 'pay:hist:' + u.email, 0, 49])) || [], rows = ids.length ? await cmd(['MGET', ...ids.map((i) => 'pay:p:' + i)]) : [];
    const payments = rows.filter(Boolean).map((r) => JSON.parse(r)).map((p) => ({ id: p.id, plan: p.plan, amountMinor: p.amountMinor, currency: p.currency, status: p.status, at: p.createdAt, refundedMinor: (p.refunds || []).filter((x) => x.status !== 'failed').reduce((n, x) => n + x.amountMinor, 0) }));
    return NextResponse.json({ subscription: s ? { plan: s.plan, kind: s.kind, status: s.kind === 'prepaid' && s.status === 'active' && !hasAccess(s) ? 'expired' : s.status, active: hasAccess(s), amountMinor: s.amountMinor, currency: s.currency, currentEnd: s.currentEnd, canCancel: s.kind === 'recurring' && ['active'].includes(s.status) && hasAccess(s) } : null, payments, manual: !s && (await getJ('acct:' + u.email))?.subscription === 'active' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return NextResponse.json({ subscription: null, payments: [] }); }
}
