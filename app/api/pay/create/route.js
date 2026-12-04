import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/auth';
import { currentUser } from '@/lib/session';
import { dbReady } from '@/lib/redis';
import { getJ, hit } from '@/lib/trial';
import { isDisabled } from '@/lib/audit';
import { getPlans, KEYS, paymentState, planPurchasable } from '@/lib/plans';
import { createCheckout, getSub, hasAccess, customerError, noteRzpError, clearRzpHealth } from '@/lib/payments';
const err = (m, s = 400) => NextResponse.json({ error: m }, { status: s });
// Starts a Razorpay checkout. The amount ALWAYS comes from the server's plan config, never from the browser.
export async function POST(req) {
  if (!sameOrigin(req)) return err('Bad origin', 403);
  const u = await currentUser(); if (!u) return err('Please sign in first.', 401);
  if (!dbReady()) return err('Payments are not available.', 503);
  try {
    if (await isDisabled(u.email)) return err('This account has been deactivated. Please contact support.', 403);
    const cfg = await getPlans({ fresh: true }); if (!paymentState(cfg).active) return err('Payments are not available yet.', 403);
    const k = String((await req.json().catch(() => ({}))).plan || ''); if (!KEYS.includes(k) || !planPurchasable(cfg, k)) return err('This plan is not available for purchase.', 403);
    if (await hit('rl:payc:' + u.email, 10, 600)) return err('Too many attempts. Try again in a few minutes.', 429);
    const a = await getJ('acct:' + u.email), cur = await getSub(u.email);
    if (cur && hasAccess(cur) && cur.kind === 'lifetime') return err('You already have Lifetime access. Nothing more to buy.', 409);
    if (cur && hasAccess(cur) && cur.kind === 'recurring') return err('You have an automatically renewing subscription. Cancel it from your profile before buying a new plan.', 409);
    if (!cur && a && a.subscription === 'active') return err('Your account already has an active plan granted by JINI support.', 409);
    // an active prepaid plan CAN be renewed early: the new period is added to the time that is left
    const out = await createCheckout(u, k, cfg); await clearRzpHealth(); // a working checkout proves the keys are good
    return NextResponse.json(out, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) { await noteRzpError(e); const c = customerError(e); return err(c.message, c.status); }
}
