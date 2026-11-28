'use client';
import Link from 'next/link';
import { useRef, useEffect, useState } from 'react';
import { useUser } from '@/lib/useUser';
import { useDismiss } from './Dismiss';
export default function AuthNav() {
  const u = useUser(), ref = useRef(null), [t, setT] = useState(null); useDismiss(ref);
  useEffect(() => { if (u) fetch('/api/trial', { cache: 'no-store' }).then((r) => r.json()).then((d) => setT(d.trial || null)).catch(() => {}); }, [u]);
  async function out() { await fetch('/api/auth/logout', { method: 'POST' }); location.href = '/'; }
  if (!u) return <Link className="login" href="/login">Login</Link>;
  const st = t && t.state, d = t && t.daysLeft;
  const label = st === 'trial_active' ? `7-Day Free Trial · ${d} ${d === 1 ? 'day' : 'days'} left` : st === 'trial_expired' ? 'Trial expired' : st === 'no_trial' ? 'No free trial' : st === 'subscribed' ? 'Subscribed' : st === 'not_activated' ? 'Start free trial' : null;
  const first = u.name.split(' ')[0];
  return (<>{label && <Link className={`tbadge${st === 'trial_active' || st === 'subscribed' ? '' : ' off'}`} href={st === 'not_activated' ? '/activate' : '/profile'}>{label}</Link>}<details ref={ref} className="pm"><summary aria-label="Account menu"><span className="ini">{first[0]?.toUpperCase()}</span><span className="hi">{first}</span></summary>
    <div className="pmp" onClick={() => { if (ref.current) ref.current.open = false; }}><b>{u.name}</b><small>{u.email}</small>{label && <span className="tstat">{label}</span>}<Link href="/profile">My profile</Link><button type="button" onClick={out}>Sign out</button></div></details></>);
}
