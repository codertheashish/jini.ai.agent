import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { cmd, dbReady } from '@/lib/redis';
import { getJ } from '@/lib/trial';
import { syncEntitlement } from '@/lib/payments';
import { syncPlanSheets } from '@/lib/sheets';
// Daily sweep (Vercel Cron): expires subscriptions whose paid period (+3 day grace) has ended. Requires CRON_SECRET, which Vercel sends as a Bearer token.
export async function GET(req) {
  const want = process.env.CRON_SECRET || '', got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!want || got.length !== want.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!dbReady()) return NextResponse.json({ error: 'Storage unavailable.' }, { status: 503 });
  let n = 0, changed = 0; for (const e of (await cmd(['SMEMBERS', 'idx:subs'])) || []) { const a = await getJ('acct:' + e); n++; if (!a) continue; const before = a.subscription; await syncEntitlement(a); if (a.subscription !== before) changed++; }
  try { await syncPlanSheets(); } catch { /* sheets are optional */ } // expiry without any event: the sheet still shows the new status
  return NextResponse.json({ ok: true, checked: n, changed });
}
