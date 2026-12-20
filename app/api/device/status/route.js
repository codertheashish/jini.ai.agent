import { NextResponse } from 'next/server';
import { cmd, dbReady } from '@/lib/redis';
import { readDeviceToken, getJ, stateOf, isAllowed, hit } from '@/lib/trial';
import { isDisabled } from '@/lib/audit';
import { syncEntitlement, getSub, hasAccess } from '@/lib/payments';
import { noteDevice } from '@/lib/devicemeta';
const err = (m, s) => NextResponse.json({ error: m }, { status: s });
// Desktop polls this with its signed device token. Expiry is computed here with the server clock.
export async function GET(req) {
  if (!dbReady()) return err('Trial service is not configured.', 503);
  const id = readDeviceToken(req.headers.get('authorization')); if (!id) return err('Invalid device token.', 401);
  try {
    if (await hit('rl:status:' + id, 600, 3600)) return err('Too many requests.', 429);
    await noteDevice(id, { name: req.headers.get('x-jini-device-name'), os: req.headers.get('x-jini-os'), appVersion: req.headers.get('x-jini-app-version') }).catch(() => {}); // "last seen" and details, if the app sends them
    const email = await cmd(['GET', 'devacct:' + id]), a = email ? await syncEntitlement(await getJ('acct:' + email)) : null;
    if (email && (await isDisabled(email))) return NextResponse.json({ state: 'disabled', allowed: false, message: 'This account has been deactivated.' });
    const st = stateOf(a && a.deviceId === id ? a : null);
    const out = { ...st, allowed: isAllowed(st) };
    if (!out.allowed && email) { const s = await getSub(email); if (s && s.kind === 'prepaid' && (s.status === 'expired' || (s.status === 'active' && !hasAccess(s)))) { out.subscriptionExpired = true; out.expiredPlan = s.plan; out.expiredAt = s.currentEnd; } } // the app shows "renew" instead of a generic block
    if (!out.allowed) out.renewUrl = new URL(req.url).origin + '/plans';
    return NextResponse.json(out, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return err('Service unavailable.', 502); }
}
