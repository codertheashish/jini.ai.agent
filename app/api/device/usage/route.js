import { NextResponse } from 'next/server';
import { cmd, dbReady } from '@/lib/redis';
import { readDeviceToken, hit } from '@/lib/trial';
import { addUsage } from '@/lib/devicemeta';
const err = (m, s) => NextResponse.json({ error: m }, { status: s });
// JINI Desktop reports usage with its signed device token: { conversations?, messages? } = how many since its last report. Only an ACTIVATED device may report.
export async function POST(req) {
  if (!dbReady()) return err('Service is not configured.', 503);
  const id = readDeviceToken(req.headers.get('authorization')); if (!id) return err('Invalid device token.', 401);
  const b = await req.json().catch(() => null); if (!b || typeof b !== 'object') return err('Invalid request.', 400);
  const n = (v) => (v === undefined ? 0 : Number.isInteger(v) && v >= 0 && v <= 10000 ? v : NaN), c = n(b.conversations), m = n(b.messages);
  if (Number.isNaN(c) || Number.isNaN(m)) return err('conversations and messages must be whole numbers between 0 and 10000.', 400);
  try {
    if (await hit('rl:usage:' + id, 240, 3600)) return err('Too many reports.', 429);
    if (!(await cmd(['GET', 'devacct:' + id]))) return err('This device is not activated.', 403);
    await addUsage(id, { conversations: c, messages: m }); return NextResponse.json({ ok: true });
  } catch { return err('Service unavailable.', 502); }
}
