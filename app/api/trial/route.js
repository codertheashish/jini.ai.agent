import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/session';
import { dbReady } from '@/lib/redis';
import { getJ, stateOf } from '@/lib/trial';
import { isDisabled } from '@/lib/audit';
import { syncEntitlement } from '@/lib/payments';
import { legacyManual } from '@/lib/activation';
export async function GET() {
  const u = await currentUser(); if (!u || (await isDisabled(u.email))) return NextResponse.json({ error: 'Sign in' }, { status: 401 });
  if (!dbReady()) return NextResponse.json({ trial: null });
  try { return NextResponse.json({ trial: stateOf(await syncEntitlement(await getJ('acct:' + u.email))), manual: await legacyManual() }, { headers: { 'Cache-Control': 'no-store' } }); } catch { return NextResponse.json({ trial: null }); }
}
