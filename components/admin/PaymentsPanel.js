'use client';
import { useState, useEffect } from 'react';
import { api } from './AdminKit';
const money = (m, c = 'INR') => (c === 'INR' ? '₹' : c + ' ') + (m / 100).toLocaleString('en-IN');
const T = (ms) => (ms ? new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');
export default function PaymentsPanel() {
  const [d, setD] = useState(null), [q, setQ] = useState(''), [msg, setMsg] = useState({ t: '', ok: true }), [busy, setBusy] = useState(false);
  const load = async (s = q) => { try { setD(await api('/api/admin/payments' + (s ? '?q=' + encodeURIComponent(s) : ''))); } catch (e) { setMsg({ t: e.message, ok: false }); } };
  useEffect(() => { load(''); }, []);
  const act = async (body, ok) => { setBusy(true); setMsg({ t: '', ok: true }); try { await api('/api/admin/payments', 'POST', { ...body, confirm: true }); setMsg({ t: ok, ok: true }); await load(); } catch (e) { setMsg({ t: e.message, ok: false }); } setBusy(false); };
  const refund = (p) => { const left = p.amountMinor - (p.refunds || []).reduce((n, r) => n + r.amountMinor, 0), a = prompt(`Refund how many ₹? Leave empty for the full remaining ${money(left, p.currency)}.`, ''); if (a === null) return; if (!confirm(`Refund ${a ? '₹' + a : money(left, p.currency)} to ${p.email}? ${a ? '' : 'A full refund also ends their access.'}`)) return; act({ action: 'refund', paymentId: p.id, amount: a }, 'Refund requested.'); };
  const check = () => act({ action: 'check_connection' }, 'Razorpay accepted your API keys.');
  if (!d) return <p>{msg.t || 'Loading…'}</p>; const s = d.state;
  return (<>
    {d.health && <div className="card" role="alert" style={{ borderColor: '#e5484d' }}><b style={{ color: '#e5484d' }}>Customers are being blocked: {d.health.code === 'RZP_AUTH' ? 'Razorpay is rejecting your API keys' : 'Razorpay problem'}</b><p>{d.health.message}</p><small>Last seen {T(d.health.t)} · {d.health.mode} mode</small></div>}
    <div className="card"><p>Mode: <b>{s.mode === 'live' ? 'LIVE' : 'Test'}</b> · Customers can pay: <b>{s.active ? 'YES' : 'NO'}</b> · Webhook secret: <b>{d.webhookConfigured ? 'set' : 'not set'}</b>{!s.active && <small> — {s.blockers.join('; ')}</small>}</p>
      <p className="cap">Webhook URL for the Razorpay dashboard: <code>{typeof location !== 'undefined' ? location.origin : ''}/api/pay/webhook</code> — events: payment.captured, payment.failed, order.paid, subscription.activated, subscription.charged, subscription.halted, subscription.cancelled, subscription.completed, subscription.paused, subscription.resumed, refund.created, refund.processed.</p>
      <p className="cap">Key in use: <code>{d.keys.maskedKeyId || 'none'}</code> ({d.keys.mode}){d.keys.cleaned.length > 0 && <> · stray spaces/quotes were removed from {d.keys.cleaned.join(', ')}</>}</p>
      <button className="btn sm" disabled={busy} onClick={check}>Check Razorpay connection</button></div>
    <p role="status" className={msg.ok ? 'ok' : 'err'}>{msg.t}</p>
    <div className="srow" style={{ gap: 8, padding: 0 }}><input aria-label="Search" placeholder="Search email or payment id" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} /><button className="btn sm" onClick={() => load()}>Search</button></div>
    <h3>Subscriptions ({d.subscriptions.length})</h3>
    {d.subscriptions.length === 0 ? <div className="empty">No website subscriptions yet.</div> : <div className="atable"><table><thead><tr><th>Customer</th><th>Plan</th><th>Status</th><th>Price</th><th>Period ends</th><th></th></tr></thead><tbody>{d.subscriptions.map((x) => <tr key={x.email}><td>{x.email}</td><td>{x.plan} (v{x.priceVersion})</td><td>{x.status}{x.active ? '' : ' · no access'}</td><td>{money(x.amountMinor, x.currency)}</td><td>{x.kind === 'lifetime' ? 'Never' : T(x.currentEnd)}</td>
      <td>{x.kind === 'recurring' && x.active && <><button className="btn sm" disabled={busy} onClick={() => confirm('Cancel at the end of the paid period?') && act({ action: 'cancel', email: x.email, atCycleEnd: true }, 'Will cancel at period end.')}>Cancel at period end</button> <button className="btn sm" disabled={busy} onClick={() => confirm('Cancel NOW and remove access immediately?') && act({ action: 'cancel', email: x.email, atCycleEnd: false }, 'Cancelled.')}>Cancel now</button></>}</td></tr>)}</tbody></table></div>}
    <h3>Payments ({d.payments.length})</h3>
    {d.payments.length === 0 ? <div className="empty">No payments yet.</div> : <div className="atable"><table><thead><tr><th>Time</th><th>Customer</th><th>Plan</th><th>Amount</th><th>Status</th><th>Payment id</th><th></th></tr></thead><tbody>{d.payments.map((p) => <tr key={p.id}><td>{T(p.createdAt)}</td><td>{p.email}</td><td>{p.plan}</td><td>{money(p.amountMinor, p.currency)}</td><td>{p.status.replace('_', ' ')}{p.mode === 'test' ? ' · test' : ''}</td><td><small>{p.id}</small></td>
      <td>{['captured', 'partially_refunded'].includes(p.status) && <button className="btn sm" disabled={busy} onClick={() => refund(p)}>Refund</button>}</td></tr>)}</tbody></table></div>}
    {d.events.length > 0 && <details><summary>Recent webhook events</summary>{d.events.map((e, i) => <p key={i}><small>{T(e.t)} · {e.event}</small></p>)}</details>}</>);
}
