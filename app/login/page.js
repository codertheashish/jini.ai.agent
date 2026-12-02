'use client';
import { useState, useEffect } from 'react';
import PasswordInput from '@/components/PasswordInput';
const G = () => <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M23 12.300c0-.8-.1-1.600-.2-2.300H12v4.400h6.200a5.300 5.300 0 0 1-2.300 3.500v2.900h3.700c2.200-2 3.400-5 3.400-8.500z" /><path fill="#34A853" d="M12 24c3.100 0 5.700-1 7.600-2.800l-3.700-2.900c-1 .7-2.300 1.100-3.900 1.100-3 0-5.500-2-6.400-4.700H1.800v3A12 12 0 0 0 12 24z" /><path fill="#FBBC05" d="M5.600 14.700a7.200 7.200 0 0 1 0-4.600v-3H1.800a12 12 0 0 0 0 10.600z" /><path fill="#EA4335" d="M12 4.800c1.700 0 3.200.6 4.400 1.700l3.300-3.300A12 12 0 0 0 1.800 7.100l3.800 3C6.500 6.800 9 4.800 12 4.800z" /></svg>;
export default function Login() {
  const [mode, setMode] = useState('signin'), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [next, setNext] = useState('/'), [note, setNote] = useState('');
  const [step, setStep] = useState('form'), [ch, setCh] = useState(null), [wait, setWait] = useState(0); // step: form | otp | forgot | reset ; ch = { email, chal, purpose }
  useEffect(() => { const q = new URLSearchParams(location.search); if (q.get('mode') === 'signup') setMode('signup'); const n = q.get('next'); if (n && /^\/(?!\/)/.test(n)) setNext(n); if (q.get('reason') === 'download') setNote('Sign in to download Jini.'); const e = q.get('error'); if (e) setMsg(e === 'google-not-set' ? 'Google sign-in is not set up yet.' : e === 'disabled' ? 'This account has been deactivated. Please contact support.' : 'Google sign-in failed. Try again.'); }, []);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(t); }, [wait]);
  const post = async (path, body) => { const r = await fetch('/api/auth/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { ok: r.ok, j: await r.json().catch(() => ({})) }; };
  async function submit(e) {
    e.preventDefault(); setBusy(true); setMsg(''); setNote('');
    const { ok, j } = await post(mode, Object.fromEntries(new FormData(e.target))); setBusy(false);
    if (ok && j.otp) { setCh({ email: j.email, chal: j.chal, purpose: j.purpose }); setWait(j.retryAfter || 0); setStep('otp'); } else setMsg(j.error || 'Something went wrong.');
  }
  async function verify(e) {
    e.preventDefault(); setBusy(true); setMsg('');
    const { ok, j } = await post('verify-otp', { ...ch, code: new FormData(e.target).get('code') }); setBusy(false); if (ok) location.href = next; else setMsg(j.error || 'Something went wrong.');
  }
  async function resend(purpose) {
    setBusy(true); setMsg(''); const { ok, j } = await post('resend-otp', { email: ch.email, chal: ch.chal, purpose }); setBusy(false);
    if (ok) { setWait(j.retryAfter || 0); setNote('A new code was sent. The old one no longer works.'); } else { if (j.retryAfter) setWait(j.retryAfter); setMsg(j.error || 'Could not send a code.'); if (j.restart) { setStep('form'); setCh(null); } }
  }
  async function forgot(e) {
    e.preventDefault(); setBusy(true); setMsg(''); const email = new FormData(e.target).get('email'); const { ok, j } = await post('forgot', { email }); setBusy(false);
    if (ok) { setCh({ email: j.email, chal: j.chal, purpose: 'reset' }); setWait(j.retryAfter || 0); setNote('If that email has a JINI account, we sent a 6-digit code to it.'); setStep('reset'); } else { if (j.retryAfter) setWait(j.retryAfter); setMsg(j.error || 'Something went wrong.'); }
  }
  async function reset(e) {
    e.preventDefault(); setBusy(true); setMsg(''); const f = new FormData(e.target); const { ok, j } = await post('reset', { ...ch, code: f.get('code'), password: f.get('password') }); setBusy(false);
    if (ok) { setStep('form'); setMode('signin'); setCh(null); setNote('Your password was changed. Sign in with the new password.'); } else setMsg(j.error || 'Something went wrong.');
  }
  const su = mode === 'signup', back = () => { setStep('form'); setCh(null); setMsg(''); setNote(''); };
  const Resend = ({ purpose }) => <p className="or"><button type="button" className="linkbtn" disabled={busy || wait > 0} onClick={() => resend(purpose)}>{wait > 0 ? `Resend code (${wait}s)` : 'Resend code'}</button> · <button type="button" className="linkbtn" onClick={back}>Back</button></p>;
  if (step === 'otp') return (<div className="auth"><h1>{ch.purpose === 'signup' ? 'Verify your email' : 'Check your email'}</h1>
    <p>We sent a 6-digit code to <b>{ch.email}</b>. It expires in 10 minutes and works once.</p>{note && <p className="ok">{note}</p>}
    <form onSubmit={verify}><label htmlFor="c">6-digit code</label><input id="c" name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" autoFocus required style={{ letterSpacing: '.4em', fontSize: '1.3rem', textAlign: 'center' }} />
      <button className="btn p" style={{ width: '100%' }} disabled={busy}>{busy ? 'Please wait…' : ch.purpose === 'signup' ? 'Verify and create account' : 'Verify and sign in'}</button></form>
    <p role="alert" className="err">{msg}</p><Resend purpose={ch.purpose} /></div>);
  if (step === 'forgot') return (<div className="auth"><h1>Reset your password</h1><p>Enter your account email. We will send a 6-digit code.</p>
    <form onSubmit={forgot}><label htmlFor="e">Email</label><input id="e" name="email" type="email" autoComplete="email" required /><button className="btn p" style={{ width: '100%' }} disabled={busy || wait > 0}>{busy ? 'Please wait…' : wait > 0 ? `Wait ${wait}s` : 'Send code'}</button></form>
    <p role="alert" className="err">{msg}</p><p className="or"><button type="button" className="linkbtn" onClick={back}>Back to sign in</button></p></div>);
  if (step === 'reset') return (<div className="auth"><h1>Choose a new password</h1>{note && <p className="ok">{note}</p>}
    <form onSubmit={reset}><label htmlFor="c">6-digit code</label><input id="c" name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" autoFocus required style={{ letterSpacing: '.4em', fontSize: '1.3rem', textAlign: 'center' }} />
      <label htmlFor="p">New password</label><PasswordInput id="p" name="password" minLength={8} autoComplete="new-password" required /><button className="btn p" style={{ width: '100%' }} disabled={busy}>{busy ? 'Please wait…' : 'Change password'}</button></form>
    <p role="alert" className="err">{msg}</p><Resend purpose="reset" /></div>);
  return (<div className="auth"><h1>{su ? 'Create your account' : 'Welcome back'}</h1>
    {note && <p className="ok">{note}</p>}
    <a className="btn gbtn" href={'/api/auth/google?next=' + encodeURIComponent(next)}><G />Continue with Google</a><p className="or">or use your email</p>
    <form onSubmit={submit}>
      {su && <><label htmlFor="n">Name</label><input id="n" name="name" autoComplete="name" maxLength={60} required /></>}
      <label htmlFor="e">Email</label><input id="e" name="email" type="email" autoComplete="email" required />
      <label htmlFor="p">Password</label><PasswordInput id="p" name="password" minLength={su ? 8 : 1} autoComplete={su ? 'new-password' : 'current-password'} required />
      <button className="btn p" style={{ width: '100%' }} disabled={busy}>{busy ? 'Please wait…' : su ? 'Create account' : 'Sign in'}</button>
    </form>
    <p role="alert" className="err">{msg}</p>
    {!su && <p className="or"><button type="button" className="linkbtn" onClick={() => { setStep('forgot'); setMsg(''); setNote(''); }}>Forgot password?</button></p>}
    <p className="or">{su ? 'Already have an account?' : 'New to Jini?'} <button className="linkbtn" onClick={() => { setMode(su ? 'signin' : 'signup'); setMsg(''); }}>{su ? 'Sign in' : 'Create an account'}</button></p>
  </div>);
}
