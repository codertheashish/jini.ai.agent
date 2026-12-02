import SubscribeButton from '@/components/SubscribeButton';
import CheckoutButton from '@/components/CheckoutButton';
import { getSite } from '@/lib/cmsContent';
import { getPlans, KEYS, priceText, planPurchasable } from '@/lib/plans';
import { PLAN_RULES as RULES } from '@/lib/cmsFields';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Subscription plans', description: 'Try JINI free for 7 days. Monthly, Yearly and Lifetime plans are coming soon.' };
export default async function Plans() {
  const S = await getSite(), cfg = await getPlans();
  return (<div className="wrap doc" style={{ maxWidth: 1040 }}><h1>{S.t('plans.title')}</h1>
    <p>{S.t('plans.intro')}</p>
    <div className="plans3" style={{ marginTop: 32 }}>{KEYS.filter((k) => cfg.plans[k].enabled).map((k) => { const c = cfg.plans[k], live = c.status === 'available'; return (
      <div className="card plan" key={k}><h3>{c.name}</h3>
        {live ? <p className="price">{priceText(c, k) || 'Pricing on request'}</p> : <span className="soon">Coming Soon</span>}
        <p style={{ marginBottom: 18 }}>{c.desc}</p>
        {c.features.length > 0 && <ul style={{ color: 'var(--mute)', paddingLeft: 18, margin: '0 0 18px', textAlign: 'left' }}>{c.features.map((f) => <li key={f} style={{ margin: '6px 0' }}>{f}</li>)}</ul>}
        {live ? (c.showButton && (planPurchasable(cfg, k) ? <CheckoutButton plan={k} /> : <SubscribeButton plan={c.name} payUrl={c.payUrl} />)) : <p className="note">{S.t('plans.soon.note')}</p>}</div>); })}</div>
    <h2>{S.t('plans.rules.title')}</h2>
    <ul style={{ color: 'var(--mute)', paddingLeft: 20 }}>{RULES.map((r, i) => <li key={r} style={{ margin: '8px 0' }}>{S.t(`plans.rule.${i}`)}</li>)}</ul>
    <p style={{ marginTop: 24, fontSize: '.92rem' }}>See our <a href="/pricing-policy">Subscription and Pricing Policy</a> and <a href="/refund-policy">Refund and Cancellation Policy</a>.</p>
  </div>);
}
