'use client';
import { useState } from 'react';
import PasswordInput from '@/components/PasswordInput';
import { validateName, validateEmail, passwordChecks, validatePassword } from '@/lib/passwordRules';
const G = () => <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M23 12.300c0-.8-.1-1.600-.2-2.300H12v4.400h6.200a5.300 5.300 0 0 1-2.300 3.500v2.900h3.700c2.200-2 3.400-5 3.400-8.500z" /><path fill="#34A853" d="M12 24c3.100 0 5.700-1 7.600-2.800l-3.700-2.900c-1 .7-2.300 1.100-3.900 1.100-3 0-5.500-2-6.400-4.700H1.800v3C3.700 21.300 7.500 24 12 24z" /><path fill="#FBBC05" d="M5.600 14.700a7.200 7.200 0 0 1 0-4.600v-3H1.800a12 12 0 0 0 0 10.600z" /><path fill="#EA4335" d="M12 4.800c1.700 0 3.200.6 4.400 1.700l3.300-3.300C17.700 1.200 15.100 0 12 0 7.500 0 3.700 2.700 1.800 6.600l3.800 3c.9-2.700 3.400-4.800 6.400-4.800z" /></svg>;
// Create Account: Full Name, Email, Password. The same rules (lib/passwordRules.js) are enforced again on the server.
export default function Signup() {
  const [f, setF] = useState({ name: '', email: '', password: '' }), [errs, setErrs] = useState({}), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [tried, setTried] = useState(false), [exists, setExists] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const checks = passwordChecks(f.password);
  const validate = () => { const n = validateName(f.name), e = validateEmail(f.email), p = validatePassword(f.password), o = {}; if (!n.ok) o.name = n.error; if (!e.ok) o.email = e.error; if (!p.ok) o.password = p.errors; return o; };
  async function submit(ev) {
    ev.preventDefault(); setTried(true); setMsg(''); setExists(false); const o = validate(); setErrs(o); if (Object.keys(o).length) { setMsg('Please fix the highlighted fields.'); return; }
    setBusy(true);
    try {
      const r = await fetch('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) }), j = await r.json().catch(() => ({}));
      if (r.ok) { location.href = j.redirect || '/login?registered=1'; return; }
      setBusy(false); setErrs(j.fields || {}); setExists(!!j.exists); setMsg(j.error || 'Something went wrong. Please try again.');
    } catch { setBusy(false); setMsg('Could not reach the server. Check your connection and try again.'); }
  }
  const fe = (k) => (errs[k] ? <p id={'e-' + k} className="err" role="alert" style={{ margin: '6px 0 0', fontSize: '.88rem' }}>{[].concat(errs[k]).join(' ')}</p> : null);
  return (<div className="auth"><h1>Create your account</h1>
    <a className="btn gbtn" href="/api/auth/google?next=%2F"><G />Continue with Google</a><p className="or">or create an account with your email</p>
    <form onSubmit={submit} noValidate>
      <label htmlFor="n">Full name</label><input id="n" name="name" autoComplete="name" value={f.name} onChange={set('name')} maxLength={80} aria-invalid={!!errs.name} aria-describedby={errs.name ? 'e-name' : undefined} />{fe('name')}
      <label htmlFor="e">Email address</label><input id="e" name="email" type="email" autoComplete="email" value={f.email} onChange={set('email')} maxLength={120} aria-invalid={!!errs.email} aria-describedby={errs.email ? 'e-email' : undefined} />{fe('email')}
      <label htmlFor="p">Password</label><PasswordInput id="p" name="password" autoComplete="new-password" value={f.password} onChange={set('password')} maxLength={128} aria-invalid={!!errs.password} aria-describedby="pw-rules" />
      <ul id="pw-rules" aria-label="Password requirements" style={{ listStyle: 'none', margin: '10px 0 4px', padding: 0, fontSize: '.88rem', display: 'grid', gap: 4 }}>
        {checks.map((c) => <li key={c.id} className={c.ok ? 'ok' : tried ? 'err' : ''} style={c.ok || tried ? undefined : { color: 'var(--mute)' }}><span aria-hidden="true">{c.ok ? '✓' : tried ? '✗' : '○'}</span> {c.label}{c.ok ? ' (done)' : ''}</li>)}
      </ul>{fe('password')}
      <button className="btn p" style={{ width: '100%', marginTop: 12 }} disabled={busy}>{busy ? 'Please wait…' : 'Create account'}</button>
    </form>
    <p role="alert" className="err">{msg}{exists && <> <a href="/login">Go to Login</a></>}</p>
    <p className="or">Already have an account? <a href="/login">Sign in</a></p>
  </div>);
}
