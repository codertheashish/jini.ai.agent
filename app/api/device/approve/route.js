import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/auth';
import { currentUser } from '@/lib/session';
import { cmd, dbReady } from '@/lib/redis';
import { activate, stateOf, hit } from '@/lib/trial';
import { isDisabled, track } from '@/lib/audit';
import { syncPlanSheets } from '@/lib/sheets';
import { syncEntitlement, getSub, hasAccess } from '@/lib/payments';
import { noteDevice } from '@/lib/devicemeta';
import { legacyManual } from '@/lib/activation';
const err = (m, s) => NextResponse.json({ error: m }, { status: s });
const MSG = { ACCOUNT_ON_OTHER_DEVICE: 'This account is already activated on another device. Ask the admin to transfer it.', DEVICE_BELONGS_TO_OTHER: 'This device is registered to another account. Ask the admin for help.' };
// Signed-in website user links a pairing code (from the desktop app) to their account. The backend decides trial eligibility.
export async function POST(req) {
  if (!sameOrigin(req)) return err('Bad origin', 403);
  const u = await currentUser(); if (!u) return err('Please sign in first.', 401);
  if (await isDisabled(u.email)) return err('This account has been deactivated. Please contact support.', 403);
  if (!dbReady()) return err('Trial service is not configured.', 503);
  if (!(await legacyManual())) return err('Activation codes are no longer used. Download JINI from this website while signed in; it activates automatically on first launch.', 403);
  const b = await req.json().catch(() => ({})), code = String(b.code || '').toUpperCase().replace(/[\s-]/g, '');
  if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) return err('Enter the 8-character code shown in Jini Desktop.', 400);
  try {
    if (await hit('rl:approve:' + u.email, 10, 3600)) return err('Too many attempts. Try again later.', 429);
    const id = await cmd(['GETDEL', 'pair:' + code]); if (!id) return err('That code is invalid or has expired. Start again from Jini Desktop.', 404);
    const r = await activate(u.email, id, { paid: hasAccess(await getSub(u.email)) });
    if (!r.error && !r.busy) await noteDevice(id, {}, { activated: true, via: 'code' }).catch(() => {}); // records WHEN this device was activated (older pairing-code flow)
    if (r.busy) return err('Another activation is in progress. Try again in a moment.', 429);
    if (r.error) return err(MSG[r.error], 409);
    const trial = stateOf(await syncEntitlement(r.acct)); track(syncPlanSheets()); // keeps the Free Trial sheet current
    const message = r.denied ? 'This device has already used its free trial, so no new trial was started.' : r.restored ? 'Welcome back. Your existing status was restored.' : 'Activated. Your 7-day free trial has started.';
    return NextResponse.json({ ok: true, message, trial });
  } catch { return err('Service unavailable.', 502); }
}
