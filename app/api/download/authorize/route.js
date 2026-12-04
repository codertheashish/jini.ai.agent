import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/auth';
import { currentUser } from '@/lib/session';
import { dbReady, cmd } from '@/lib/redis';
import { hit, nowMs } from '@/lib/trial';
import { isDisabled } from '@/lib/audit';
import { getSite } from '@/lib/cmsContent';
import { authorizeDownload, issueGrant, entitlement } from '@/lib/download';
const err = (m, s) => NextResponse.json({ error: m }, { status: s });
// Step 2 of "choose a plan, then download". The server decides; the browser's claim ("I paid", "I picked yearly") counts for nothing.
// Returns a short-lived, single-use link that only this signed-in user can open.
export async function POST(req) {
  if (!sameOrigin(req)) return err('Bad origin', 403);
  const u = await currentUser(); if (!u) return err('Please sign in first.', 401); if (!dbReady()) return err('Downloads are not available right now.', 503);
  const b = await req.json().catch(() => ({})), os = String(b.os || ''), plan = String(b.plan || '');
  if (!['windows', 'macos'].includes(os)) return err('Unknown platform.', 404);
  try {
    if (await isDisabled(u.email)) return err('This account has been deactivated. Please contact support.', 403);
    if (await hit('rl:dlauth:' + u.email, 30, 3600)) return err('Too many attempts. Try again later.', 429);
    if (!(await getSite()).downloads?.[os]) return err(`The JINI installer for ${os === 'macos' ? 'macOS' : 'Windows'} is being prepared. Please check back shortly.`, 404);
    const a = await authorizeDownload(u.email, plan); if (!a.ok) return err(a.error, a.status);
    if (plan === 'trial' && a.entitlement.trial === 'new') await cmd(['SET', 'trialpick:' + u.email, JSON.stringify({ at: nowMs(), os }), 'NX']).catch(() => {}); // eligibility noted; the 7 days still start only at the first desktop activation
    return NextResponse.json({ ok: true, url: `/api/download/${os}?g=${await issueGrant(u.email, os, plan)}` }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return err('Could not prepare the download. Please try again.', 502); }
}
