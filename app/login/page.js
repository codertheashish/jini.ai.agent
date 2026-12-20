'use client';
import { useState, useEffect } from 'react';
import PasswordInput from '@/components/PasswordInput';
const G = () => <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M23 12.300c0-.8-.1-1.600-.2-2.300H12v4.400h6.200a5.300 5.300 0 0 1-2.300 3.500v2.900h3.700c2.200-2 3.400-5 3.400-8.500z" /><path fill="#34A853" d="M12 24c3.100 0 5.700-1 7.600-2.800l-3.700-2.900c-1 .7-2.300 1.100-3.900 1.100-3 0-5.500-2-6.400-4.700H1.800v3A12 12 0 0 0 12 24z" /><path fill="#FBBC05" d="M5.600 14.700a7.200 7.200 0 0 1 0-4.600v-3H1.800a12 12 0 0 0 0 10.600z" /><path fill="#EA4335" d="M12 4.800c1.700 0 3.200.6 4.400 1.700l3.300-3.300A12 12 0 0 0 1.800 7.100l3.800 3C6.500 6.800 9 4.800 12 4.800z" /></svg>;
export default function Login() {
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [next, setNext] = useState('/'), [hasNext, setHasNext] = useState(false), [note, setNote] = useState(''), [em, setEm] = useState(''), [pw, setPw] = useState('');
  useEffect(() => { const q = new URLSearchParams(location.search); const n = q.get('next'); if (n && /^\/(?!\/)/.test(n)) { setNext(n); setHasNext(true); } if (q.get('reason') === 'download') setNote('Sign in to download Jini.'); if (q.get('registered') === '1') setNote('Account created. Sign in with your email and password, or continue with Google.'); const e = q.get('error'); if (e) setMsg(e === 'google-not-set' ? 'Google sign-in is not set up yet.' : e === 'disabled' ? 'This account has been deactivated. Please contact support.' : 'Google sign-in failed. Try again.'); }, []);
  const dest = hasNext ? next : '/profile'; // after an email login people land on their account page (Google keeps its own redirect, unchanged)
  async function submit(e) {
    e.preventDefault(); setMsg(''); setNote(''); if (!em.trim() || !pw) { setMsg('Enter your email and password.'); return; } setBusy(true);
    try { const r = await fetch('/api/auth/password-login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: em, password: pw }) }), j = await r.json().catch(() => ({})); if (r.ok) { location.href = dest; return; } setBusy(false); setMsg(j.error || 'Something went wrong. Please try again.'); }
    catch { setBusy(false); setMsg('Could not reach the server. Check your connection and try again.'); }
  }
  return (<div className="auth"><h1>Welcome to JINI</h1>
    {note && <p className="ok" role="status">{note}</p>}
    <a className="btn gbtn" href={'/api/auth/google?next=' + encodeURIComponent(next)}><G />Continue with Google</a><p className="or">or sign in with your email</p>
    <form onSubmit={submit} noValidate>
      <label htmlFor="e">Email</label><input id="e" name="email" type="email" autoComplete="email" value={em} onChange={(x) => setEm(x.target.value)} maxLength={120} />
      <label htmlFor="pw">Password</label><PasswordInput id="pw" name="password" autoComplete="current-password" value={pw} onChange={(x) => setPw(x.target.value)} maxLength={128} />
      <button className="btn p" style={{ width: '100%', marginTop: 12 }} disabled={busy}>{busy ? 'Please wait…' : 'Sign in'}</button>
    </form>
    <p role="alert" className="err">{msg}</p>
    <p className="or">New to JINI? <a href="/signup">Create an account</a></p>
  </div>);
}
