'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useUser } from '@/lib/useUser';
export default function Activate() {
  const u = useUser(), [manual, setManual] = useState(undefined), [code, setCode] = useState(''), [msg, setMsg] = useState(''), [ok, setOk] = useState(null), [busy, setBusy] = useState(false), [q, setQ] = useState('');
  useEffect(() => { fetch('/api/activation/mode', { cache: 'no-store' }).then((r) => r.json()).then((d) => setManual(!!d.manual)).catch(() => setManual(false)); const c = new URLSearchParams(location.search).get('code'); if (c) setCode(c.toUpperCase()); setQ(location.search); }, []);
  async function go(e) {
    e.preventDefault(); setBusy(true); setMsg('');
    const r = await fetch('/api/device/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) }); const j = await r.json().catch(() => ({}));
    setBusy(false); if (r.ok) setOk(j); else setMsg(j.error || 'Something went wrong.');
  }
  if (u === undefined || manual === undefined) return <div className="wrap doc"><p>Loading…</p></div>;
  if (!manual) return <div className="wrap doc"><h1>Activate Jini</h1><p>Activation is automatic now. Download Jini Desktop from this website while signed in, install it and open it. It links itself to your account and your 7-day free trial starts on first launch. There is no code to enter.</p><p style={{ marginTop: 20 }}><Link className="btn p" href="/downloads">Go to downloads</Link></p></div>;
  if (!u) return <div className="wrap doc"><h1>Activate Jini</h1><p>Sign in to link Jini Desktop to your account.</p><p style={{ marginTop: 20 }}><Link className="btn p" href={'/login?next=' + encodeURIComponent('/activate' + q)}>Login</Link></p></div>;
  if (ok) return <div className="wrap doc"><h1>{ok.trial.state === 'no_trial' ? 'Device linked' : 'You are all set'}</h1><p role="status">{ok.message}</p><p style={{ marginTop: 20 }}><Link className="btn p" href="/profile">View my trial status</Link></p></div>;
  return (<div className="wrap doc"><h1>Activate Jini</h1><p>Enter the 8-character code shown in Jini Desktop. Your 7-day free trial starts when you first activate a device.</p>
    <form onSubmit={go} style={{ marginTop: 24 }}><label htmlFor="c">Activation code</label><input id="c" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={9} autoComplete="off" spellCheck={false} required style={{ letterSpacing: '.2em', fontSize: '1.2rem' }} />
      <button className="btn p" disabled={busy}>{busy ? 'Activating…' : 'Activate'}</button></form><p role="alert" className="err">{msg}</p></div>);
}
