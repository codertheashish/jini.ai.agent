import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/auth';
import { currentUser } from '@/lib/session';
import { cancelFor } from '@/lib/payments';
import { hit } from '@/lib/trial';
// Customer cancels their recurring subscription. Access continues until the end of the period already paid for.
export async function POST(req) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin' }, { status: 403 });
  const u = await currentUser(); if (!u) return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 });
  try { if (await hit('rl:payx:' + u.email, 5, 600)) return NextResponse.json({ error: 'Too many attempts.' }, { status: 429 }); const s = await cancelFor(u.email, true); return NextResponse.json({ ok: true, accessUntil: s.currentEnd }); }
  catch (e) { return NextResponse.json({ error: e.status && e.status < 500 ? e.message : 'Could not cancel right now. Please try again.' }, { status: e.status || 502 }); }
}
