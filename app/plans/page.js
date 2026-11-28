import site from '@/content/site.json';
import SubscribeButton from '@/components/SubscribeButton';
export const metadata = { title: 'Subscription plans', description: 'Try JINI free for 7 days. Monthly, Yearly and Lifetime plans are coming soon.' };
const PLANS = [['monthly', 'Monthly Plan', 'Pay month by month.'], ['yearly', 'Yearly Plan', 'Pay once a year.'], ['lifetime', 'Lifetime Access', 'A one-time purchase. Details will be shared at launch.']];
const RULES = ['Every computer gets one 7-day free trial, starting when you first activate Jini on it.', 'An account can be active on one computer at a time.', 'A new account or a reinstall does not start another trial on the same computer.', 'When the 7 days end, Jini pauses until you subscribe.'];
export default function Plans() {
  const cfg = site.plans || {};
  return (<div className="wrap doc" style={{ maxWidth: 1040 }}><h1>Subscription plans</h1>
    <p>Try Jini free for 7 days. Paid plans are coming soon.</p>
    <div className="plans3" style={{ marginTop: 32 }}>{PLANS.map(([k, n, d]) => { const c = cfg[k] || {}, live = c.status === 'available'; return (
      <div className="card plan" key={k}><h3>{n}</h3>
        {live ? <p className="price">{c.price || 'Pricing on request'}</p> : <span className="soon">Coming Soon</span>}
        <p style={{ marginBottom: 18 }}>{d}</p>
        {live ? <SubscribeButton plan={n} payUrl={c.payUrl} /> : <p className="note">Pricing will be announced here before launch. Nothing can be purchased yet.</p>}</div>); })}</div>
    <h2>How the trial and plans work</h2>
    <ul style={{ color: 'var(--mute)', paddingLeft: 20 }}>{RULES.map((r) => <li key={r} style={{ margin: '8px 0' }}>{r}</li>)}</ul>
    <p style={{ marginTop: 24, fontSize: '.92rem' }}>See our <a href="/pricing-policy">Subscription and Pricing Policy</a> and <a href="/refund-policy">Refund and Cancellation Policy</a>.</p>
  </div>);
}
