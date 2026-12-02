import { NextResponse } from 'next/server';
import { dbReady } from '@/lib/redis';
import { redeem } from '@/lib/activation';
// Called by JINI Desktop on its first launch with the token that was written into the installer when it was downloaded. No cookies, no typing.
// Body: { token, deviceHash, deviceName?, os?, appVersion? }  ->  { ok, deviceToken, trial, message }
export async function POST(req) {
  if (!dbReady()) return NextResponse.json({ error: 'Activation service is not configured.', code: 'UNAVAILABLE' }, { status: 503 });
  const b = await req.json().catch(() => ({})), r = await redeem(req, b);
  return NextResponse.json(r.body || { error: r.error, code: r.code }, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
}
