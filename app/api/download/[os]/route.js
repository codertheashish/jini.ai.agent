import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/session';
import { dbReady } from '@/lib/redis';
import { hit } from '@/lib/trial';
import { isDisabled } from '@/lib/audit';
import { getSite } from '@/lib/cmsContent';
import { issueDownload, markStamped, stampTransform } from '@/lib/activation';
import { authorizeDownload, peekGrant, spendGrant } from '@/lib/download';
export const dynamic = 'force-dynamic'; export const maxDuration = 60;
const NAME = { windows: 'JINI-Setup.exe', macos: 'JINI.dmg' };
// The personalised download. Signed-in users only. The installer is streamed from your configured download URL with a one-time activation token
// written into its reserved slot (see docs/DESKTOP_AUTO_ACTIVATION.md). The token is never shown to the user and never returned as text.
export async function GET(req, { params }) {
  const os = String((await params).os || ''), url = new URL(req.url); if (!NAME[os]) return NextResponse.json({ error: 'Unknown platform.' }, { status: 404 });
  const sfs = req.headers.get('sec-fetch-site'); if (sfs && !['same-origin', 'same-site', 'none'].includes(sfs)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 }); // no cross-site triggering
  const u = await currentUser(); if (!u) return NextResponse.redirect(url.origin + '/login?next=' + encodeURIComponent('/downloads'));
  if (!dbReady()) return NextResponse.json({ error: 'Downloads are not available right now.' }, { status: 503 });
  const choose = (why) => NextResponse.redirect(`${url.origin}/downloads?choose=${os}${why ? '&reason=' + why : ''}`);
  const gid = url.searchParams.get('g') || ''; if (!gid) return choose(''); // no direct downloads: the plan picker (and the server's check) comes first
  try {
    const grant = await peekGrant(gid, u.email, os); if (!grant) return choose('expired'); // unknown, expired, already used, another user's or another platform's link
    const auth = await authorizeDownload(u.email, grant.plan); if (!auth.ok) return choose('plan'); // entitlement is checked AGAIN now, not only when the link was issued
    if (await isDisabled(u.email)) return NextResponse.json({ error: 'This account has been deactivated. Please contact support.' }, { status: 403 });
    if (await hit('rl:dl:' + u.email, 20, 3600)) return NextResponse.json({ error: 'Too many downloads. Try again later.' }, { status: 429 });
    const src = (await getSite()).downloads?.[os]; if (!src) return NextResponse.json({ error: `The JINI installer for ${os === 'macos' ? 'macOS' : 'Windows'} is being prepared. Please check back shortly.` }, { status: 404 });
    const test = process.env.DOWNLOAD_TEST_MODE === '1', su = new URL(src); if (!(su.protocol === 'https:' || (test && su.protocol === 'http:')) || su.username) return NextResponse.json({ error: 'The installer link is not valid. Please contact support.' }, { status: 502 });
    const up = await fetch(su, { cache: 'no-store', redirect: 'follow', signal: AbortSignal.timeout(20000) }).catch(() => null);
    if (!up || !up.ok || !up.body) return NextResponse.json({ error: 'The installer could not be fetched right now. Please try again.' }, { status: 502 });
    if (!(await spendGrant(gid))) return choose('expired'); // the link works once; a second simultaneous request loses
    const { token, rec } = await issueDownload(u.email, os, req); // only after the installer is confirmed available, so no orphan tokens
    const name = decodeURIComponent(su.pathname.split('/').pop() || '').replace(/[^\w.\- ()]/g, '').slice(0, 80) || NAME[os];
    const h = { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }; const len = up.headers.get('content-length'); if (len) h['Content-Length'] = len;
    return new Response(up.body.pipeThrough(stampTransform(token, (found) => markStamped(rec.id, found))), { headers: h });
  } catch { return NextResponse.json({ error: 'Could not start the download. Please try again.' }, { status: 502 }); }
}
