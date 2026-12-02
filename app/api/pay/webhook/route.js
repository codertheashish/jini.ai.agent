import { NextResponse } from 'next/server';
import { cmd, dbReady } from '@/lib/redis';
import * as rz from '@/lib/razorpay';
import { handleEvent } from '@/lib/payments';
// Razorpay webhook. Needs RAZORPAY_WEBHOOK_SECRET. Verified against the RAW body, de-duplicated by event id, and it keeps working
// for existing customers (renewals, refunds, cancellations) even while new payments are switched off.
export async function POST(req) {
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) return NextResponse.json({ error: 'Webhook not configured.' }, { status: 503 });
  const raw = await req.text();
  if (!rz.verifyWebhookSig(raw, req.headers.get('x-razorpay-signature'))) return NextResponse.json({ error: 'Invalid signature.' }, { status: 400 });
  if (!dbReady()) return NextResponse.json({ error: 'Storage unavailable.' }, { status: 503 }); // Razorpay will retry
  let evt; try { evt = JSON.parse(raw); } catch { return NextResponse.json({ error: 'Invalid body.' }, { status: 400 }); }
  const eid = req.headers.get('x-razorpay-event-id') || '';
  try {
    if (eid && (await cmd(['SET', 'pay:evt:' + eid, '1', 'NX', 'EX', '604800'])) !== 'OK') return NextResponse.json({ ok: true, duplicate: true });
    try { await handleEvent(evt); } catch (e) { if (eid) await cmd(['DEL', 'pay:evt:' + eid]).catch(() => {}); throw e; } // let Razorpay retry
    await cmd(['LPUSH', 'pay:events', JSON.stringify({ t: Date.now(), event: String(evt.event || '').slice(0, 60), id: eid })]); await cmd(['LTRIM', 'pay:events', 0, 99]);
    return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ error: 'Processing failed.' }, { status: 500 }); }
}
