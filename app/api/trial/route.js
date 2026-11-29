import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { readUserToken, UCOOKIE } from '@/lib/session';
import { dbReady } from '@/lib/redis';
import { getJ, stateOf } from '@/lib/trial';
import { isDisabled } from '@/lib/audit';
export async function GET() {
  const u = readUserToken((await cookies()).get(UCOOKIE)?.value); if (!u || (await isDisabled(u.email))) return NextResponse.json({ error: 'Sign in' }, { status: 401 });
  if (!dbReady()) return NextResponse.json({ trial: null });
  try { return NextResponse.json({ trial: stateOf(await getJ('acct:' + u.email)) }, { headers: { 'Cache-Control': 'no-store' } }); } catch { return NextResponse.json({ trial: null }); }
}
