'use client';
import { useState, useEffect } from 'react';
import { api } from './AdminKit';
const KEYS = ['monthly', 'yearly', 'lifetime'], LBL = { monthly: 'Monthly', yearly: 'Yearly', lifetime: 'Lifetime' };
const money = (m) => '₹' + (m / 100).toLocaleString('en-IN');
export default function PlansEditor() {
  const [d, setD] = useState(null), [f, setF] = useState(null), [msg, setMsg] = useState({ t: '', ok: true }), [busy, setBusy] = useState(false);
  const say = (t, ok = true) => setMsg({ t, ok });
  const toForm = (c) => Object.fromEntries(KEYS.map((k) => { const p = c.plans[k]; return [k, { ...p, price: p.amountMinor ? String(p.amountMinor / 100) : '', featuresText: p.features.join('\n') }]; }));
  const load = async () => { try { const r = await api('/api/admin/plans'); setD(r); setF(toForm(r.config)); } catch (e) { say(e.message, false); } };
  useEffect(() => { load(); }, []);
  if (!d || !f) return <p>{msg.t || 'Loading…'}</p>;
  const set = (k, v) => setF({ ...f, [k]: { ...f[k], ...v } });
  const body = (confirmPrice) => ({ confirmPrice, plans: Object.fromEntries(KEYS.map((k) => [k, { enabled: f[k].enabled, status: f[k].status, name: f[k].name, desc: f[k].desc, features: f[k].featuresText.split('\n'), price: f[k].price, priceLabel: f[k].priceLabel, payUrl: f[k].payUrl, showButton: f[k].showButton }])) });
  async function save() {
    const changed = KEYS.filter((k) => Math.round(Number(f[k].price || 0) * 100) !== d.config.plans[k].amountMinor);
    if (changed.length && !confirm('Price change:\n' + changed.map((k) => `${LBL[k]}: ${money(d.config.plans[k].amountMinor)} → ${money(Math.round(Number(f[k].price || 0) * 100))}`).join('\n') + '\n\nNew customers pay the new price. Existing subscribers keep the price they signed up at. Go live now?')) return;
    setBusy(true); say(''); try { const r = await api('/api/admin/plans', 'PUT', body(changed.length > 0)); setD(r); setF(toForm(r.config)); say('Saved. The Plans page is updated.'); } catch (e) { say(e.message, false); } setBusy(false);
  }
  async function payments(on) {
    let confirmText; if (on) { if (d.state.mode === 'live') { confirmText = prompt('LIVE mode. Real money will be charged. Type ENABLE LIVE PAYMENTS to continue.'); if (!confirmText) return; } else if (!confirm('Turn the payments switch ON? (Test mode: no real money.)')) return; } else if (!confirm('Turn payments OFF? Nobody will be able to start a new payment.')) return;
    setBusy(true); say(''); try { const r = await api('/api/admin/plans', 'POST', { action: 'payments', on, confirmText }); setD(r); say(on ? 'Payments switch is ON.' : 'Payments are OFF.'); } catch (e) { say(e.message, false); } setBusy(false);
  }
  const s = d.state;
  return (<>
    <div className="card"><h3>Payments</h3>
      <p>Mode: <b>{s.mode === 'live' ? 'LIVE (real money)' : 'Test'}</b> · Server flag PAYMENTS_ENABLED: <b>{s.envEnabled ? 'true' : 'false'}</b> · Razorpay keys: <b>{s.keysConfigured ? 'set' : 'not set'}</b> · Admin switch: <b>{s.adminOn ? 'ON' : 'OFF'}</b></p>
      <p>Customers can pay: <b>{s.active ? 'YES' : 'NO'}</b>{!s.active && <small> — blocked because: {s.blockers.join('; ')}</small>}</p>
      <button className="btn sm p" disabled={busy || s.adminOn} onClick={() => payments(true)}>Activate payments</button> <button className="btn sm" disabled={busy || !s.adminOn} onClick={() => payments(false)}>Deactivate payments</button>
      <p className="cap">Payments need all three: the server flag, Razorpay keys and this switch. Keep them off until you have tested in Test Mode.</p></div>
    <p role="status" className={msg.ok ? 'ok' : 'err'}>{msg.t}</p>
    {KEYS.map((k) => { const p = f[k], cur = d.config.plans[k]; return (<div className="card" key={k} style={{ marginBottom: 14 }}><h3>{LBL[k]} plan</h3>
      <label><input type="checkbox" checked={p.enabled} onChange={(e) => set(k, { enabled: e.target.checked })} /> Plan ON (shown on the Plans page; OFF hides it and blocks purchase)</label>
      <label>Status<select value={p.status} onChange={(e) => set(k, { status: e.target.value })}><option value="coming_soon">Coming Soon</option><option value="available">Available</option></select></label>
      <label>Name<input maxLength={60} value={p.name} onChange={(e) => set(k, { name: e.target.value })} /></label>
      <label>Description<textarea rows={2} maxLength={300} value={p.desc} onChange={(e) => set(k, { desc: e.target.value })} /></label>
      <label>Features (one per line, up to 12)<textarea rows={4} value={p.featuresText} onChange={(e) => set(k, { featuresText: e.target.value })} /></label>
      <label>Price in ₹ (INR){k !== 'lifetime' ? ` per ${k === 'monthly' ? 'month' : 'year'}` : ', one time'}<input inputMode="decimal" placeholder="e.g. 499" value={p.price} onChange={(e) => set(k, { price: e.target.value })} /></label>
      <label>Price text shown when no price is set (optional)<input maxLength={40} value={p.priceLabel} onChange={(e) => set(k, { priceLabel: e.target.value })} /></label>
      <label>External payment link (optional, https://…)<input maxLength={300} value={p.payUrl} onChange={(e) => set(k, { payUrl: e.target.value })} /></label>
      <label><input type="checkbox" checked={p.showButton} onChange={(e) => set(k, { showButton: e.target.checked })} /> Show the Subscribe button when Available</label>
      {cur.versions.length > 0 && <details><summary>Price history ({cur.versions.length})</summary>{[...cur.versions].reverse().map((v) => <p key={v.v}>v{v.v}: {money(v.amountMinor)} · {new Date(v.at).toLocaleString()}{v.v === cur.priceVersion ? ' (current)' : ''}{v.rzpPlanIds && Object.keys(v.rzpPlanIds).length ? ` · Razorpay ${Object.entries(v.rzpPlanIds).map(([m, i]) => m + ': ' + i).join(', ')}` : ''}</p>)}<small>Existing subscribers stay on the version they bought.</small></details>}</div>); })}
    <p><button className="btn p" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save plans'}</button></p></>);
}
