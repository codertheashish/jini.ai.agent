import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/auth';
import { currentUser } from '@/lib/session';
import { dbReady } from '@/lib/redis';
import { getJ } from '@/lib/trial';
import * as rz from '@/lib/razorpay';
import { markOrderPaid, markSubscriptionActive } from '@/lib/payments';
const err = (m, s = 400) => NextResponse.json({ error: m }, { status: s });
// Called by the browser after Checkout succeeds. The HMAC-SHA256 signature is verified on the server before anything is granted.
// The result is idempotent with the webhook, which is the source of truth if the browser never gets here.
export async function POST(req) {
  if (!sameOrigin(req)) return err('Bad origin', 403);
  const u = await currentUser(); if (!u) return err('Please sign in first.', 401); if (!dbReady()) return err('Payments are not available.', 503);
  const b = await req.json().catch(() => ({})), pid = String(b.razorpay_payment_id || ''), sig = String(b.razorpay_signature || ''), oid = String(b.razorpay_order_id || ''), sid = String(b.razorpay_subscription_id || '');
  if (!pid || !sig || (!oid && !sid)) return err('Invalid payment response.');
  try {
    const id = sid || oid, rec = await getJ('pay:rec:' + id);
    if (!rec || rec.email !== u.email || rec.kind !== (sid ? 'subscription' : 'order')) return err('Payment not found for this account.', 404);
    if (!(sid ? rz.verifySubscriptionSig(sid, pid, sig) : rz.verifyOrderSig(oid, pid, sig))) return err('Payment signature could not be verified.', 400);
    let pay = { id: pid, amount: sid ? undefined : rec.amountMinor, currency: rec.currency }; // the amount is the one the SERVER fixed when the order was created
    try { const f = await rz.fetchPayment(pid); pay = { ...f }; if (f.status === 'authorized' && !sid) pay = { ...(await rz.capturePayment(pid, rec.amountMinor, rec.currency)) }; } catch { /* the signature is already proof of payment; details also arrive by webhook */ }
    let r; if (sid) { let se = null; try { se = await rz.fetchSubscription(sid); } catch {} r = await markSubscriptionActive(rec, se, pay); } else r = await markOrderPaid(rec, pay);
    if (!r.ok) return err('Payment received but could not be confirmed automatically. Support will activate it.', 409);
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return err('Could not confirm the payment. If you were charged, access is activated automatically within a few minutes.', 502); }
}
