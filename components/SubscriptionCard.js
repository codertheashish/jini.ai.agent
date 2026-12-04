'use client';
import { useEffect, useState } from 'react';
const money = (m, c = 'INR') => (c === 'INR' ? '₹' : c + ' ') + (m / 100).toLocaleString('en-IN');
const fmt = (ms) => new Date(ms).toLocaleDateString(undefined, { dateStyle: 'medium' });
const LBL = { expired: 'Expired', active: 'Active', cancelling: 'Ends at period end', cancelled: 'Cancelled', halted: 'Payment failed', refunded: 'Refunded', completed: 'Completed', paused: 'Paused', created: 'Pending' };
// Shown on My profile only when the customer has paid through the website.
export default function SubscriptionCard() {
  const [d, setD] = useState(null), [msg, setMsg] = useState('');
  const load = () => fetch('/api/pay/me', { cache: 'no-store' }).then((r) => r.json()).then(setD).catch(() => {});
  useEffect(() => { load(); }, []);
  if (!d || (!d.subscription && !d.payments?.length)) return null; const s = d.subscription;
  async function cancel() { if (!confirm('Cancel your subscription? You keep access until the end of the period you already paid for.')) return; const r = await fetch('/api/pay/cancel', { method: 'POST' }), j = await r.json().catch(() => ({})); setMsg(r.ok ? 'Cancelled. You keep access until ' + fmt(j.accessUntil) + '.' : j.error || 'Could not cancel.'); load(); }
  return (<div className="card" style={{ marginTop: 20 }}><h3>Subscription</h3>
    {s && <p><b style={{ textTransform: 'capitalize' }}>{s.plan}</b> · {LBL[s.status] || s.status} · {money(s.amountMinor, s.currency)}{s.kind === 'recurring' ? ` / ${s.plan === 'yearly' ? 'year' : 'month'}` : s.kind === 'prepaid' ? ` for ${s.plan === 'yearly' ? '1 year' : '1 month'} (one-time, no automatic renewal)` : ' one time'}{s.kind !== 'lifetime' && s.currentEnd ? <><br /><small>{s.status === 'expired' ? 'Expired on ' : s.status === 'cancelling' ? 'Access until ' : s.kind === 'prepaid' ? 'Access until ' : 'Current period ends '}{fmt(s.currentEnd)}</small></> : null}</p>}
    {s?.kind === 'prepaid' && <p><a className="btn sm" href="/plans">{s.status === 'expired' ? 'Renew' : 'Renew early'}</a></p>}
    {s?.canCancel && <button className="btn sm" onClick={cancel}>Cancel subscription</button>}<p role="status" className="ok">{msg}</p>
    {d.payments?.length > 0 && <details><summary>Payment history ({d.payments.length})</summary>{d.payments.map((p) => <p key={p.id}><small>{fmt(p.at)} · {p.plan} · {money(p.amountMinor, p.currency)} · {p.status.replace('_', ' ')}{p.refundedMinor ? ` (refunded ${money(p.refundedMinor, p.currency)})` : ''}</small></p>)}</details>}</div>);
}
