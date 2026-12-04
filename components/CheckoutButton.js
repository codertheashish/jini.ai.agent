'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useUser } from '@/lib/useUser';
import { runCheckout } from '@/lib/checkout';
// Razorpay Standard Checkout on the Plans page. Shown only when the server says payments are active for this plan.
export default function CheckoutButton({ plan, label = 'Subscribe' }) {
  const u = useUser(), [busy, setBusy] = useState(false), [msg, setMsg] = useState({ t: '', ok: false });
  if (u === undefined) return <button className="btn p" disabled>{label}</button>;
  if (!u) return <Link className="btn p" href="/login?next=/plans">Sign in to subscribe</Link>;
  async function pay() { setBusy(true); setMsg({ t: '', ok: false }); const r = await runCheckout(plan); setBusy(false); if (r.ok) setMsg({ t: 'Payment received. Your plan is active.', ok: true }); else if (r.error) setMsg({ t: r.error, ok: false }); }
  return (<><button className="btn p" disabled={busy || msg.ok} onClick={pay}>{busy ? 'Opening…' : msg.ok ? 'Paid' : label}</button>
    {msg.t && <p role="status" className={msg.ok ? 'ok' : 'err'} style={{ marginTop: 10 }}>{msg.t} {msg.ok && <><Link href="/profile">View my plan</Link> · <Link href="/downloads">Download</Link></>}</p>}</>);
}
