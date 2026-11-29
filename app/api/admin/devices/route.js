import { NextResponse } from 'next/server';
import { isAdmin, sameOrigin } from '@/lib/auth';
import { cmd, dbReady } from '@/lib/redis';
import { getJ, setJ, stateOf } from '@/lib/trial';
import { adminLog, track } from '@/lib/audit';
import { syncPlanSheets } from '@/lib/sheets';
const PLANS = ['monthly', 'yearly', 'lifetime'];
const err = (m, s = 400) => NextResponse.json({ error: m }, { status: s });
export async function GET() {
  if (!(await isAdmin())) return err('Unauthorized', 401); if (!dbReady()) return err('Database not configured.', 503);
  try {
    const emails = (await cmd(['SMEMBERS', 'idx:accts'])).slice(0, 200), flagged = new Set(await cmd(['SMEMBERS', 'idx:flagged'])), rows = [];
    for (const e of emails) { const a = await getJ('acct:' + e); if (a) rows.push({ email: e, ...stateOf(a), device: a.deviceId ? a.deviceId.slice(0, 8) : null, flagged: !!a.deviceId && flagged.has(a.deviceId), deviceAt: a.deviceAt, plan: a.plan || '' }); }
    return NextResponse.json({ rows });
  } catch { return err('Service unavailable.', 502); }
}
// Admin-only: "release" frees the device binding (trial dates are KEPT, so no reset). "reset" deletes the account's trial record entirely.
export async function POST(req) {
  if (!(await isAdmin())) return err('Unauthorized', 401); if (!sameOrigin(req)) return err('Bad origin', 403);
  const { action, email, plan } = await req.json().catch(() => ({})); if (typeof email !== 'string' || !['release', 'reset', 'subscribe', 'unsubscribe'].includes(action)) return err('Invalid request.');
  try {
    const a = await getJ('acct:' + email); if (!a) return err('Account not found.', 404);
    if (action === 'subscribe' || action === 'unsubscribe') { if (action === 'subscribe' && !PLANS.includes(plan)) return err('Choose a plan: monthly, yearly or lifetime.'); a.subscription = action === 'subscribe' ? 'active' : 'none'; a.plan = action === 'subscribe' ? plan : ''; if (action === 'subscribe') a.subAt = Date.now(); await setJ('acct:' + email, a); }
    else if (action === 'release') { if (a.deviceId) { await cmd(['DEL', 'devacct:' + a.deviceId]); } a.deviceId = ''; await setJ('acct:' + email, a); }
    else { if (a.deviceId) await cmd(['DEL', 'devacct:' + a.deviceId, 'device:' + a.deviceId, 'devemails:' + a.deviceId]); await cmd(['DEL', 'acct:' + email]); await cmd(['SREM', 'idx:accts', email]); }
    await adminLog(req, 'device.' + action, email, action === 'subscribe' ? plan : ''); track(syncPlanSheets());
    return NextResponse.json({ ok: true });
  } catch { return err('Service unavailable.', 502); }
}
