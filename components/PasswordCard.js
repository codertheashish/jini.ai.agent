'use client';
import { useEffect, useState } from 'react';
import PasswordInput from '@/components/PasswordInput';
import { passwordChecks } from '@/lib/passwordRules';
// My profile: add or change the account password. Accounts that have none (created with Google) can add one; others must give the current password.
export default function PasswordCard() {
  const [has, setHas] = useState(null), [cur, setCur] = useState(''), [nw, setNw] = useState(''), [msg, setMsg] = useState({ t: '', ok: false }), [busy, setBusy] = useState(false), [tried, setTried] = useState(false);
  useEffect(() => { fetch('/api/auth/set-password', { cache: 'no-store' }).then((r) => r.json()).then((j) => setHas(!!j.hasPassword)).catch(() => setHas(false)); }, []);
  if (has === null) return null;
  const checks = passwordChecks(nw);
  async function save(e) {
    e.preventDefault(); setTried(true); setMsg({ t: '', ok: false }); if (!checks.every((c) => c.ok)) { setMsg({ t: 'Please choose a stronger password.', ok: false }); return; } setBusy(true);
    try { const r = await fetch('/api/auth/set-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentPassword: cur, newPassword: nw }) }), j = await r.json().catch(() => ({}));
      setBusy(false); if (r.ok) { setHas(true); setCur(''); setNw(''); setTried(false); setMsg({ t: 'Password saved. Other browsers were signed out.', ok: true }); } else setMsg({ t: [].concat(j.fields?.currentPassword || j.fields?.newPassword || j.error || 'Could not save the password.').join(' '), ok: false }); }
    catch { setBusy(false); setMsg({ t: 'Could not reach the server.', ok: false }); }
  }
  return (<div className="card" style={{ marginTop: 20 }}><h3>{has ? 'Change password' : 'Add a password'}</h3>
    {!has && <p className="cap">Your account has no password yet. Add one to sign in with your email and password as well as Google.</p>}
    <form onSubmit={save} noValidate>
      {has && <><label htmlFor="cp">Current password</label><PasswordInput id="cp" name="current" autoComplete="current-password" value={cur} onChange={(x) => setCur(x.target.value)} maxLength={128} /></>}
      <label htmlFor="np">New password</label><PasswordInput id="np" name="new" autoComplete="new-password" value={nw} onChange={(x) => setNw(x.target.value)} maxLength={128} aria-describedby="np-rules" />
      <ul id="np-rules" style={{ listStyle: 'none', margin: '8px 0', padding: 0, fontSize: '.88rem', display: 'grid', gap: 4 }}>{checks.map((c) => <li key={c.id} className={c.ok ? 'ok' : tried ? 'err' : ''} style={c.ok || tried ? undefined : { color: 'var(--mute)' }}><span aria-hidden="true">{c.ok ? '✓' : tried ? '✗' : '○'}</span> {c.label}</li>)}</ul>
      <button className="btn sm p" disabled={busy}>{busy ? 'Saving…' : has ? 'Change password' : 'Save password'}</button></form>
    <p role="status" className={msg.ok ? 'ok' : 'err'}>{msg.t}</p></div>);
}
