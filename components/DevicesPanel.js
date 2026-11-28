'use client';
import { useEffect, useState } from 'react';
export default function DevicesPanel() {
  const [rows, setRows] = useState(null), [msg, setMsg] = useState('');
  async function load() { const r = await fetch('/api/admin/devices'); const j = await r.json().catch(() => ({})); if (r.ok) setRows(j.rows); else { setRows([]); setMsg(j.error || ''); } }
  useEffect(() => { load(); }, []);
  async function act(action, email) {
    if (!confirm(action === 'subscribe' ? `Activate the subscription for ${email}?` : action === 'unsubscribe' ? `End the subscription for ${email}?` : action === 'reset' ? `RESET the trial for ${email}? They will get a brand-new trial.` : `Release the device of ${email}?`)) return;
    const r = await fetch('/api/admin/devices', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, email }) }); const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? 'Done.' : j.error || 'Failed.'); load();
  }
  return (<section><h2>Devices and trials</h2><p className="cap">Release = lets the account activate on a new device (trial dates are kept). Reset = deletes the trial record (use rarely).</p>
    {msg && <p role="status" className="ok">{msg}</p>}
    {rows === null ? <p>Loading…</p> : rows.length === 0 ? <div className="empty">No activated accounts yet.</div> : <div style={{ overflowX: 'auto' }}><table className="dt"><thead><tr><th>Account</th><th>State</th><th>Trial ends</th><th>Device</th><th /></tr></thead><tbody>
      {rows.map((r) => <tr key={r.email}><td>{r.email}</td><td>{r.state}{r.flagged ? ' ⚠' : ''}</td><td>{r.trialExpires ? new Date(r.trialExpires).toLocaleString() : '—'}</td><td>{r.device || 'released'}</td>
        <td><button className="btn sm" onClick={() => act('release', r.email)}>Release</button> <button className="btn sm" onClick={() => act('reset', r.email)}>Reset</button> <button className="btn sm" onClick={() => act(r.state === 'subscribed' ? 'unsubscribe' : 'subscribe', r.email)}>{r.state === 'subscribed' ? 'End sub' : 'Activate sub'}</button></td></tr>)}</tbody></table></div>}
  </section>);
}
