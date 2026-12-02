'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useUser } from '@/lib/useUser';
// Razorpay Standard Checkout. Shown only when the server says payments are active for this plan.
// The browser never decides the amount: /api/pay/create returns the order or subscription the server created.
function loadCheckout() {
  return new Promise((res, rej) => {
    if (window.Razorpay) return res();
    const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = res; s.onerror = () => rej(new Error('Could not load the payment window. Check your connection.')); document.body.appendChild(s);
  });
}
export default function CheckoutButton({ plan, label = 'Subscribe' }) {
  const u = useUser(), [busy, setBusy] = useState(false), [msg, setMsg] = useState({ t: '', ok: false });
  if (u === undefined) return <button className="btn p" disabled>{label}</button>;
  if (!u) return <Link className="btn p" href="/login?next=/plans">Sign in to subscribe</Link>;
  async function pay() {
    setBusy(true); setMsg({ t: '', ok: false });
    try {
      const r = await fetch('/api/pay/create', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan }) }), j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Could not start the payment.');
      await loadCheckout();
      const o = { key: j.keyId, name: j.name, description: j.description, prefill: j.prefill, theme: { color: '#9b5cff' }, modal: { ondismiss: () => setBusy(false) },
        handler: async (resp) => { try { const v = await fetch('/api/pay/verify', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(resp) }), vj = await v.json().catch(() => ({})); if (!v.ok) throw new Error(vj.error || 'Could not confirm the payment.'); setMsg({ t: 'Payment received. Your subscription is active.', ok: true }); } catch (e) { setMsg({ t: e.message, ok: false }); } setBusy(false); } };
      if (j.kind === 'order') o.order_id = j.orderId; else o.subscription_id = j.subscriptionId;
      const rp = new window.Razorpay(o); rp.on('payment.failed', (x) => { setMsg({ t: x?.error?.description || 'The payment failed. You have not been charged.', ok: false }); setBusy(false); }); rp.open();
    } catch (e) { setMsg({ t: e.message, ok: false }); setBusy(false); }
  }
  return (<><button className="btn p" disabled={busy || msg.ok} onClick={pay}>{busy ? 'Opening…' : msg.ok ? 'Subscribed' : label}</button>
    {msg.t && <p role="status" className={msg.ok ? 'ok' : 'err'} style={{ marginTop: 10 }}>{msg.t} {msg.ok && <Link href="/profile">View my subscription</Link>}</p>}</>);
}
