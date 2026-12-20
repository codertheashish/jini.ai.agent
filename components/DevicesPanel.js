'use client';
import { useEffect, useState } from 'react';
export default function DevicesPanel() {
  const [rows, setRows] = useState(null), [msg, setMsg] = useState(''), [pl, setPl] = useState({});
  async function load() { const r = await fetch('/api/admin/devices'); const j = await r.json().catch(() => ({})); if (r.ok) setRows(j.rows); else { setRows([]); setMsg(j.error || ''); } }
  useEffect(() => { load(); }, []);
  async function act(action, email, plan) {
    if (!confirm(action === 'subscribe' ? `Activate the ${plan} plan for ${email}?` : action === 'unsubscribe' ? `End the subscription for ${email}?` : action === 'reset' ? `RESET the trial for ${email}? They will get a brand-new trial.` : `Release the device of ${email}?`)) return;
    const r = await fetch('/api/admin/devices', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, email, plan }) }); const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? 'Done.' : j.error || 'Failed.'); load();
  }
  const T = (ms) => (ms ? new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');
  const D = (ms) => (ms ? new Date(ms).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—');
  const money = (m, c = 'INR') => (c === 'INR' ? '₹' : c + ' ') + (m / 100).toLocaleString('en-IN');
  const tone = { subscribed: '#3ddc97', trial_active: '#5ac8fa', expired: '#ff8a8a', trial_expired: '#ff8a8a', revoked: '#ff8a8a', downloaded: '#ffb84d', no_trial: '#ffb84d', none: 'inherit' };
  const DL = { issued: 'waiting', activated: 'activated', expired: 'link expired', revoked: 'revoked', superseded: 'replaced', rejected: 'rejected' };
  return (<section><h2>Accounts, devices and subscriptions</h2><p className="cap">Every account is listed: registered, downloaded, trial, paid. Release = lets the account activate on a new device (trial dates are kept). Reset = deletes the trial record (use rarely).</p>
    {msg && <p role="status" className="ok">{msg}</p>}
    {rows === null ? <p>Loading…</p> : rows.length === 0 ? <div className="empty">No accounts yet.</div> : <div style={{ overflowX: 'auto' }}><table className="dt"><thead><tr><th>Account</th><th>Plan and access</th><th>Dates</th><th>Device</th><th>Download and first launch</th><th>Payments</th><th /></tr></thead><tbody>
      {rows.map((r) => <tr key={r.email}>
        <td>{r.email}{r.name && <><br /><small>{r.name}</small></>}<br /><small>registered {D(r.registeredAt)}</small></td>
        <td><b>{r.planLabel}</b><br /><span style={{ color: tone[r.access?.code] }}>{r.access?.label || r.state}</span>{r.flagged ? ' ⚠' : ''}</td>
        <td><small>{r.trial ? (r.trial.skippedBecausePaid ? 'Free trial not used (paid plan)' : <>Trial {D(r.trial.startedAt)} → {D(r.trial.expiresAt)}{r.trial.daysLeft ? ` (${r.trial.daysLeft} left)` : ''}</>) : 'No trial started'}{r.subscription && <><br />{r.subscription.plan}: {D(r.subscription.startedAt)} → {r.subscription.kind === 'lifetime' ? 'never expires' : D(r.subscription.currentEnd)}</>}</small></td>
        <td>{r.device ? <><b>{r.device.name || 'Name not reported'}</b>{r.device.platform ? ` · ${r.device.platform}` : ''}<br /><small title={r.device.id} style={{ wordBreak: 'break-all' }}>ID {r.device.id.slice(0, 16)}…{r.device.os ? <><br />{r.device.os}</> : null}{r.device.appVersion ? ` · app ${r.device.appVersion}` : ''}<br />activated {T(r.device.activatedAt)}{r.device.lastSeen ? <><br />last seen {T(r.device.lastSeen)}</> : null}{r.device.usage ? <><br />{r.device.usage.conversations} conversations · {r.device.usage.messages} messages</> : null}</small></> : r.hasAcct ? 'released' : '—'}</td>
        <td><b>{r.launch?.label}</b>{r.launch?.detail && <><br /><small>{r.launch.detail}</small></>}{r.download?.slotMissing && <><br /><small className="err">this installer had no activation slot</small></>}
          {r.downloads?.length > 0 && <details><summary><small>{r.downloads.length} download{r.downloads.length === 1 ? '' : 's'} · last {T(r.download.at)}</small></summary>{r.downloads.map((d, i) => <p key={i}><small>{T(d.at)} · {d.os} · {DL[d.status] || d.status}{d.activatedAt ? ` · first launch ${T(d.activatedAt)}` : ''}</small></p>)}</details>}</td>
        <td><b>{r.payments?.status}</b>{r.payments?.captured > 0 && <><br /><small>{r.payments.captured} paid · {money(r.payments.totalPaidMinor)}</small></>}{r.payments?.failed > 0 && <><br /><small className="err">{r.payments.failed} failed attempt{r.payments.failed === 1 ? '' : 's'}</small></>}
          {r.payments?.history?.length > 0 && <details><summary><small>history</small></summary>{r.payments.history.map((p) => <p key={p.id}><small>{T(p.at)} · {p.plan} · {money(p.amountMinor, p.currency)} · {String(p.status).replace('_', ' ')}{p.refundedMinor ? ` (refunded ${money(p.refundedMinor, p.currency)})` : ''}</small></p>)}</details>}</td>
        <td>{r.hasAcct ? <><button className="btn sm" onClick={() => act('release', r.email)}>Release</button> <button className="btn sm" onClick={() => act('reset', r.email)}>Reset</button> {r.state !== 'subscribed' && <select aria-label={`Plan for ${r.email}`} value={pl[r.email] || 'monthly'} onChange={(e) => setPl({ ...pl, [r.email]: e.target.value })} style={{ width: 'auto', margin: '0 4px', padding: '6px 8px' }}><option value="monthly">Monthly</option><option value="yearly">Yearly</option><option value="lifetime">Lifetime</option></select>}<button className="btn sm" onClick={() => act(r.state === 'subscribed' ? 'unsubscribe' : 'subscribe', r.email, pl[r.email] || 'monthly')}>{r.state === 'subscribed' ? 'End sub' : 'Activate plan'}</button></> : <small>Actions appear once the app is launched. Manage payments in the Payments tab.</small>}</td></tr>)}
    </tbody></table></div>}
  </section>);
}
