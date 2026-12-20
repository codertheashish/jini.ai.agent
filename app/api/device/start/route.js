import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { cmd, dbReady } from '@/lib/redis';
import { deviceIdOf, makeDeviceToken, hit } from '@/lib/trial';
import { noteDevice } from '@/lib/devicemeta';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const err = (m, s) => NextResponse.json({ error: m }, { status: s });
// Desktop calls this first: registers the device and gets a signed device token plus a short pairing code.
export async function POST(req) {
  if (!dbReady()) return err('Trial service is not configured.', 503);
  const b = await req.json().catch(() => ({})), h = String(b.deviceHash || '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(h)) return err('Invalid device hash.', 400);
  const ip = (req.headers.get('x-forwarded-for') || 'x').split(',')[0].trim(), day = Math.floor(Date.now() / 864e5), id = deviceIdOf(h);
  try {
    if (await hit(`rl:start:${ip}:${day}`, 30, 86400)) return err('Too many requests. Try again tomorrow.', 429);
    const k = `ipdev:${ip}:${day}`; await cmd(['SADD', k, id]); await cmd(['EXPIRE', k, 86400]);
    if ((await cmd(['SCARD', k])) > 5) { await cmd(['SADD', 'idx:flagged', id]); return err('Too many different devices from this network today.', 429); }
    await noteDevice(id, { name: b.deviceName, os: b.os, appVersion: b.appVersion }).catch(() => {});
    const code = Array.from(crypto.randomBytes(8), (x) => ALPHA[x % 32]).join('');
    await cmd(['SET', 'pair:' + code, id, 'EX', '600']);
    return NextResponse.json({ deviceToken: makeDeviceToken(id), code, expiresIn: 600, activateUrl: new URL(req.url).origin + '/activate?code=' + code });
  } catch { return err('Service unavailable.', 502); }
}
