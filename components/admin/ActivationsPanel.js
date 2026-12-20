'use client';
import { useState, useEffect } from 'react';
import { api } from './AdminKit';
const T = (ms) => (ms ? new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const LBL = { issued: 'Waiting for first launch', activated: 'Activated', rejected: 'Rejected', expired: 'Expired', revoked: 'Revoked', superseded: 'Replaced by newer download' };
const OUT = { trial_started: 'Free trial started', paid_activated: 'Paid plan activated (no free trial)', restored: 'Existing status restored', trial_denied: 'Device had used its trial' };
const PL = { monthly: 'Monthly', yearly: 'Yearly', lifetime: 'Lifetime' };
export default function ActivationsPanel() {
  const [d, setD] = useState(null), [q, setQ] = useState(''), [st, setSt] = useState(''), [msg, setMsg] = useState({ t: '', ok: true }), [busy, setBusy] = useState(false);
  const load = async (s = q, t = st) => { try { setD(await api('/api/admin/activations?' + new URLSearchParams({ q: s, status: t }))); } catch (e) { setMsg({ t: e.message, ok: false }); } };
  useEffect(() => { load('', ''); }, []);
  const act = async (body, ok) => { setBusy(true); setMsg({ t: '', ok: true }); try { await api('/api/admin/activations', 'POST', { ...body, confirm: true }); setMsg({ t: ok, ok: true }); await load(); } catch (e) { setMsg({ t: e.message, ok: false }); } setBusy(false); };
  if (!d) return <p>{msg.t || 'Loading…'}</p>; const c = d.counts;
  return (<>
    <div className="card"><p>Every download from the website creates a private, single-use activation token linked to the signed-in account. It is stored only as a hash and is never shown to anyone. On first launch the app activates itself: the 7-day free trial starts only for accounts that chose the free trial, and an account with a paid plan is activated on that plan without a trial.</p>
      <p><b>{c.issued}</b> waiting · <b>{c.activated}</b> activated · <b>{c.rejected}</b> rejected · <b>{c.expired}</b> expired · <b>{c.revoked}</b> revoked{c.unstamped > 0 && <> · <b style={{ color: '#ff8a8a' }}>{c.unstamped} downloads had no activation slot</b></>}</p>
      {c.unstamped > 0 && <p className="err">Some installers did not contain the activation slot, so those downloads cannot activate automatically. See docs/DESKTOP_AUTO_ACTIVATION.md.</p>}</div>
    <div className="card"><label><input type="checkbox" disabled={busy || d.manualForced} checked={d.manual} onChange={(e) => confirm(e.target.checked ? 'Turn ON the old manual 8-character code screen? Use this only while older versions of the desktop app are still in use.' : 'Turn OFF manual codes? Activation will work only through the automatic download link.') && act({ action: 'set_manual', on: e.target.checked }, e.target.checked ? 'Manual code screen is ON.' : 'Manual code screen is OFF.')} /> Allow the old manual activation code (for older desktop versions only)</label>
      {d.manualForced && <p className="cap">Forced ON by the LEGACY_MANUAL_ACTIVATION environment variable.</p>}</div>
    <p role="status" className={msg.ok ? 'ok' : 'err'}>{msg.t}</p>
    <div className="srow" style={{ gap: 8, padding: 0 }}><input aria-label="Search" placeholder="Search email or download id" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} /><select aria-label="Status" value={st} onChange={(e) => { setSt(e.target.value); load(q, e.target.value); }}><option value="">All statuses</option>{Object.keys(LBL).map((k) => <option key={k} value={k}>{LBL[k]}</option>)}</select><button className="btn sm" onClick={() => load()}>Search</button></div>
    <h3>Download and activation history ({d.rows.length})</h3>
    {d.rows.length === 0 ? <div className="empty">No downloads yet.</div> : <div className="atable"><table><thead><tr><th>Downloaded</th><th>Account</th><th>Platform</th><th>Status</th><th>Activated</th><th>Device</th><th>Network</th><th></th></tr></thead><tbody>{d.rows.map((r) => <tr key={r.id}>
      <td>{T(r.at)}<br /><small>{r.id}</small></td><td>{r.email}{d.subs?.[r.email] && <><br /><small>{PL[d.subs[r.email].plan] || d.subs[r.email].plan} · {d.subs[r.email].active ? 'active' : d.subs[r.email].status}{d.subs[r.email].currentEnd ? ` until ${new Date(d.subs[r.email].currentEnd).toLocaleDateString()}` : ''}</small></>}</td><td>{r.os}{r.stamped === false && r.status !== 'activated' && !d.accts?.[r.email] && <><br /><small className="err">no activation slot in this installer</small></>}{r.stamped === null && r.status === 'issued' && !d.accts?.[r.email] && <><br /><small>slot not verified</small></>}</td>
      <td>{r.status === 'issued' && d.accts?.[r.email] ? <>Account already activated<br /><small>{T(d.accts[r.email].at)} · {d.accts[r.email].device}</small></> : (LBL[r.status] || r.status)}{r.reason ? <><br /><small>{r.reason.replace(/_/g, ' ').toLowerCase()}</small></> : null}{r.status === 'issued' && !d.accts?.[r.email] && <><br /><small>expires {T(r.exp)}</small></>}</td>
      <td>{r.activatedAt ? <>{T(r.activatedAt)}<br /><small>{OUT[r.outcome] || ''}</small></> : '—'}</td>
      <td>{r.device ? <>{r.device.name || '—'}<br /><small>{[r.device.os, r.device.appVersion].filter(Boolean).join(' · ')}</small>{r.deviceId && <><br /><small>id {r.deviceId.slice(0, 10)}…</small></>}</> : '—'}</td>
      <td><small>{r.activationIp ? `activated from ${r.activationIp}` : `downloaded from ${r.ip}`}</small></td>
      <td>{r.status === 'issued' && <button className="btn sm" disabled={busy} onClick={() => confirm('Revoke this activation token? The installer it came with will no longer activate.') && act({ action: 'revoke', id: r.id }, 'Token revoked.')}>Revoke</button>}</td></tr>)}</tbody></table></div>}</>);
}
