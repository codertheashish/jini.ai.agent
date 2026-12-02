'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
// Server UTC timestamps, displayed in the viewer's own timezone.
const fmt = (ms) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const Fact = ({ k, v }) => <div className="fact"><small>{k}</small><b>{v}</b></div>;
export default function TrialCard() {
  const [t, setT] = useState(undefined), [manual, setManual] = useState(false);
  useEffect(() => { fetch('/api/trial', { cache: 'no-store' }).then((r) => r.json()).then((d) => { setManual(!!d.manual); setT(d.trial || null); }).catch(() => setT(null)); }, []);
  if (t === undefined) return <p>Loading trial status…</p>;
  if (!t) return <div className="card trial"><span className="tag">Free trial</span><h3>Trial status unavailable</h3><p>The trial service is not reachable right now. Please try again shortly.</p></div>;
  const s = t.state, d = t.daysLeft;
  if (s === 'trial_active') return (<div className="card trial"><div className="trow"><span className="tag">7-Day Free Trial</span><span className="chip2 on">Active</span></div>
    <h3>{d} {d === 1 ? 'day' : 'days'} remaining</h3>
    <div className="tbar" role="progressbar" aria-label="Trial days remaining" aria-valuemin={0} aria-valuemax={7} aria-valuenow={d}><i style={{ width: `${(d / 7) * 100}%` }} /></div>
    <div className="facts"><Fact k="Activated" v={fmt(t.trialStart)} /><Fact k="Expires" v={fmt(t.trialExpires)} /><Fact k="Remaining" v={`${d} ${d === 1 ? 'day' : 'days'}`} /></div>
    <p className="note">Times are shown in your local timezone. Expiry is calculated by our server.</p>
    {t.notify && <p className="warn" role="status">Your free trial ends in {t.notify} {t.notify === 1 ? 'day' : 'days'}. <Link href="/plans">See subscription plans</Link></p>}</div>);
  if (s === 'trial_expired') return (<div className="card trial exp"><div className="trow"><span className="tag">7-Day Free Trial</span><span className="chip2">Expired</span></div>
    <h3>Your 7-day free trial has expired.</h3><p>Subscribe to continue using JINI.</p>
    <div className="facts"><Fact k="Activated" v={fmt(t.trialStart)} /><Fact k="Expired on" v={fmt(t.trialExpires)} /></div>
    <Link className="btn p" href="/plans">Explore Subscription Plans</Link></div>);
  if (s === 'no_trial') return (<div className="card trial exp"><span className="tag">Free trial</span><h3>No free trial on this device</h3><p>This device has already used its one free trial.</p><Link className="btn p" href="/plans">Explore Subscription Plans</Link></div>);
  if (s === 'subscribed') return <div className="card trial"><span className="tag">Subscribed</span><h3>Your subscription is active</h3></div>;
  return (<div className="card trial"><span className="tag">7-Day Free Trial</span><h3>Not activated yet</h3>{manual ? <><p>Your trial starts when you first activate Jini Desktop on a device with this account. In Jini Desktop, get the 8-character code, then enter it on the activation page.</p><Link className="btn p" href="/activate">Enter activation code</Link></> : <><p>Download Jini Desktop from this website while signed in. It activates itself the first time you open it, and your 7-day free trial starts then. Nothing to type.</p><Link className="btn p" href="/downloads">Download Jini Desktop</Link></>}</div>);
}
