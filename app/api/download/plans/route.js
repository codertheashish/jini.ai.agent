import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/session';
import { dbReady } from '@/lib/redis';
import { getPlans, KEYS, priceText, planPurchasable, paymentState } from '@/lib/plans';
import { entitlement } from '@/lib/download';
import { getSite } from '@/lib/cmsContent';
// What the plan picker shows for the signed-in user: admin-configured plans and prices, plus what this account already owns.
export async function GET(req) {
  const u = await currentUser(); if (!u) return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 }); if (!dbReady()) return NextResponse.json({ error: 'Not available.' }, { status: 503 });
  try {
    const cfg = await getPlans(), e = await entitlement(u.email), ps = paymentState(cfg), os = new URL(req.url).searchParams.get('os') || '', installerReady = ['windows', 'macos'].includes(os) ? !!(await getSite()).downloads?.[os] : true; // a customer must never pay for a download that cannot happen yet
    const plans = KEYS.filter((k) => cfg.plans[k].enabled).map((k) => { const p = cfg.plans[k]; return { key: k, name: p.name, desc: p.desc, features: p.features, price: priceText(p, k), comingSoon: p.status !== 'available', purchasable: planPurchasable(cfg, k), owned: e.type === 'paid' && (e.kind === 'lifetime' || e.kind === 'manual' || e.plan === k), end: e.type === 'paid' && (e.plan === k || e.kind === 'manual') ? e.end : null }; });
    const trial = e.type === 'paid' ? { eligible: false, state: 'paid', message: 'You already have a paid plan.' } : e.type === 'trial' ? { eligible: true, state: 'active', end: e.end, message: 'Your free trial is active.' }
      : e.trial === 'new' ? { eligible: true, state: 'new', message: '7 days free. The trial starts when you first open JINI on your computer.' } : e.trial === 'denied' ? { eligible: false, state: 'denied', message: 'A free trial was already used on this computer.' } : { eligible: false, state: 'used', message: 'Your free trial has ended.' };
    return NextResponse.json({ email: u.email, installerReady, paymentsActive: ps.active, trial, plans, expired: e.expired || null, owns: e.type === 'paid' ? { plan: e.plan, end: e.end, kind: e.kind } : null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return NextResponse.json({ error: 'Could not load plans.' }, { status: 502 }); }
}
