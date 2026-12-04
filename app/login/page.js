'use client';
import { useState, useEffect } from 'react';
const G = () => <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M23 12.300c0-.8-.1-1.600-.2-2.300H12v4.400h6.200a5.300 5.300 0 0 1-2.300 3.500v2.900h3.700c2.200-2 3.400-5 3.400-8.500z" /><path fill="#34A853" d="M12 24c3.100 0 5.700-1 7.600-2.800l-3.700-2.900c-1 .7-2.300 1.100-3.900 1.100-3 0-5.500-2-6.400-4.700H1.800v3A12 12 0 0 0 12 24z" /><path fill="#FBBC05" d="M5.600 14.700a7.200 7.200 0 0 1 0-4.600v-3H1.800a12 12 0 0 0 0 10.600z" /><path fill="#EA4335" d="M12 4.800c1.700 0 3.200.6 4.400 1.700l3.300-3.300A12 12 0 0 0 1.800 7.100l3.800 3C6.500 6.800 9 4.800 12 4.800z" /></svg>;
export default function Login() {
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [next, setNext] = useState('/'), [hasNext, setHasNext] = useState(false), [note, setNote] = useState('');
  const [step, setStep] = useState('form'), [ch, setCh] = useState(null), [wait, setWait] = useState(0), [code, setCode] = useState(''); // step: form | otp ; ch = { email, chal, purpose }
  useEffect(() => { const q = new URLSearchParams(location.search); const n = q.get('next'); if (n && /^\/(?!\/)/.test(n)) { setNext(n); setHasNext(true); } if (q.get('reason') === 'download') setNote('Sign in to download Jini.'); const e = q.get('error'); if (e) setMsg(e === 'google-not-set' ? 'Google sign-in is not set up yet.' : e === 'disabled' ? 'This account has been deactivated. Please contact support.' : 'Google sign-in failed. Try again.'); }, []);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(t); }, [wait]);
  const post = async (path, body) => { const r = await fetch('/api/auth/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { ok: r.ok, j: await r.json().catch(() => ({})) }; };
  const dest = hasNext ? next : '/profile'; // after an email login people land on their account page (Google keeps its own redirect, unchanged)
  async function sendCode(e) { // step 1: email only
    e.preventDefault(); setBusy(true); setMsg(''); setNote('');
    const { ok, j } = await post('signin', { email: new FormData(e.target).get('email') }); setBusy(false);
    if (ok && j.otp) { setCh({ email: j.email, chal: j.chal, purpose: 'login' }); setWait(j.retryAfter || 0); setCode(''); setStep('otp'); } else { if (j.retryAfter) setWait(j.retryAfter); setMsg(j.error || 'Something went wrong.'); }
  }
  async function verify(e) { // step 2: the emailed code
    e.preventDefault(); if (code.length !== 6) { setMsg('Enter the 6-digit code.'); return; } setBusy(true); setMsg('');
    const { ok, j } = await post('verify-otp', { ...ch, code }); if (ok) { location.href = dest; return; } setBusy(false); setMsg(j.error || 'Something went wrong.'); if (j.code === 'TOO_MANY' || j.code === 'EXPIRED') setCode('');
  }
  async function resend() {
    setBusy(true); setMsg(''); setNote(''); const { ok, j } = await post('resend-otp', { email: ch.email, chal: ch.chal, purpose: 'login' }); setBusy(false);
    if (ok) { setWait(j.retryAfter || 0); setCode(''); setNote('A new code was sent. The old one no longer works.'); } else { if (j.retryAfter) setWait(j.retryAfter); setMsg(j.error || 'Could not send a code.'); if (j.restart) { setStep('form'); setCh(null); } }
  }
  const back = () => { setStep('form'); setCh(null); setMsg(''); setNote(''); setCode(''); setWait(0); };
  if (step === 'otp') return (<div className="auth"><h1>Check your email</h1>
    <p>We sent a 6-digit code to <b>{ch.email}</b>. It expires in 5 minutes and works once.</p>{note && <p className="ok" role="status">{note}</p>}
    <form onSubmit={verify}><label htmlFor="c">6-digit code</label>
      <input id="c" name="code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" autoFocus required style={{ letterSpacing: '.4em', fontSize: '1.3rem', textAlign: 'center' }} />
      <button className="btn p" style={{ width: '100%' }} disabled={busy || code.length !== 6}>{busy ? 'Please wait…' : 'Verify & Login'}</button></form>
    <p role="alert" className="err">{msg}</p>
    <p className="or"><button type="button" className="linkbtn" disabled={busy || wait > 0} onClick={resend}>{wait > 0 ? `Resend code (${wait}s)` : 'Resend code'}</button> · <button type="button" className="linkbtn" onClick={back}>Use a different email</button></p></div>);
  return (<div className="auth"><h1>Welcome to JINI</h1>
    {note && <p className="ok">{note}</p>}
    <a className="btn gbtn" href={'/api/auth/google?next=' + encodeURIComponent(next)}><G />Continue with Google</a><p className="or">or use your email</p>
    <form onSubmit={sendCode}>
      <label htmlFor="e">Email</label><input id="e" name="email" type="email" autoComplete="email" required />
      <button className="btn p" style={{ width: '100%' }} disabled={busy}>{busy ? 'Please wait…' : 'Continue with Email'}</button>
    </form>
    <p role="alert" className="err">{msg}</p>
    <p className="or">No password needed. We email you a 6-digit code.</p>
  </div>);
}
