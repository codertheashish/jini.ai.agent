'use client';
import { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { runCheckout } from '@/lib/checkout';
const fmt = (ms) => new Date(ms).toLocaleDateString(undefined, { dateStyle: 'medium' });
// Shown every time someone clicks Download for Windows / macOS. The user must pick a plan; the SERVER then decides whether the download is allowed.
export default function PlanPicker({ os, name, onClose, notice = '' }) {
  const [d, setD] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(''), [msg, setMsg] = useState(notice), box = useRef(null);
  const load = () => fetch('/api/download/plans?os=' + encodeURIComponent(os), { cache: 'no-store' }).then(async (r) => { const j = await r.json().catch(() => ({})); if (r.status === 401) { location.href = '/login?next=' + encodeURIComponent('/downloads'); return; } if (!r.ok) throw new Error(j.error || 'Could not load plans.'); setD(j); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { window.removeEventListener('keydown', k); document.body.style.overflow = o; }; }, []);
  useEffect(() => { box.current?.focus(); }, [!!d]);
  async function go(plan) { const r = await fetch('/api/download/authorize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ os, plan }) }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not start the download.'); setMsg('Your download is starting…'); window.location.assign(j.url); setTimeout(onClose, 2500); }
  async function choose(key, owned) {
    setBusy(key); setErr(''); setMsg('');
    try {
      if (key === 'trial' || owned) await go(key);
      else { const r = await runCheckout(key); if (!r.ok) { if (r.error) setErr(r.error); setBusy(''); return; } await load(); try { await go(key); } catch (e) { setErr('Payment received and your plan is active. ' + e.message + ' Choose it again to download.'); } }
    } catch (e) { setErr(e.message); }
    setBusy('');
  }
  const Card = ({ id, title, price, text, items, label, disabled, onClick, note }) => (<div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}><h3 style={{ margin: 0 }}>{title}</h3><b>{price}</b><p style={{ margin: 0, color: 'var(--mute)', fontSize: '.92rem' }}>{text}</p>
    {items?.length > 0 && <ul style={{ margin: 0, paddingLeft: 18, fontSize: '.88rem' }}>{items.slice(0, 4).map((x) => <li key={x}>{x}</li>)}</ul>}{note && <small style={{ color: 'var(--mute)' }}>{note}</small>}
    <button type="button" className="btn p" style={{ marginTop: 'auto' }} disabled={disabled || !!busy} onClick={onClick}>{busy === id ? 'Please wait…' : label}</button></div>);
  const t = d?.trial, notReady = d?.installerReady === false;
  return createPortal(<div role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()} style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,.65)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', overflowY: 'auto', padding: '4vh 12px' }}>
    <div role="dialog" aria-modal="true" aria-label={`Choose a plan to download JINI for ${name}`} tabIndex={-1} ref={box} style={{ background: 'var(--bg, #0b0b12)', border: '1px solid var(--line)', borderRadius: 16, padding: 22, width: '100%', maxWidth: 860, outline: 'none' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><div><h2 style={{ margin: 0 }}>Choose your plan</h2><p style={{ margin: '6px 0 0', color: 'var(--mute)' }}>Pick a plan to download JINI for {name}.</p></div><button type="button" aria-label="Close" className="btn sm" onClick={onClose}>✕</button></div>
      {d?.expired && <p className="err" role="alert">Your {d.expired.plan} plan expired on {fmt(d.expired.end)}. Choose a plan to renew.</p>}
      {notReady && <p role="alert" className="err">The JINI installer for {name} is being prepared. Plans open as soon as it is available, so you are never charged for a download that is not ready.</p>}
      {msg && <p role="status" className="ok">{msg}</p>}{err && <p role="alert" className="err">{err}</p>}
      {!d ? <p>{err ? '' : 'Loading plans…'}</p> : <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', marginTop: 14 }}>
        <Card id="trial" title="7 Days Free Trial" price="Free" text={t.message} label={t.state === 'active' ? `Download (trial until ${fmt(t.end)})` : 'Start free trial & download'} disabled={!t.eligible || notReady} onClick={() => choose('trial', false)} />
        {d.plans.map((p) => <Card key={p.key} id={p.key} title={p.name} price={p.price} text={p.desc} items={p.features} note={p.owned ? (p.end ? `Active until ${fmt(p.end)}` : 'You own this plan') : p.comingSoon ? '' : !p.purchasable ? 'Payments are not open yet.' : p.key === 'lifetime' ? 'One-time payment.' : 'One-time payment. No automatic renewal.'}
          label={p.owned ? 'Download' : p.comingSoon ? 'Coming soon' : !p.purchasable ? 'Not available yet' : `Pay ${p.price.split(' / ')[0].replace(/ one-time$/, '')} & download`} disabled={notReady || (!p.owned && (p.comingSoon || !p.purchasable))} onClick={() => choose(p.key, p.owned)} />)}</div>}
      <p style={{ color: 'var(--mute)', fontSize: '.82rem', marginTop: 14 }}>Your trial and plan are checked on our servers. The free trial starts the first time you open JINI on your computer.</p>
    </div></div>, document.body);
}
