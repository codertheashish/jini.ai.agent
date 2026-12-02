import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { resolveSession, startSession, UCOOKIE } from '@/lib/session';
export async function GET(req) {
  const r = await resolveSession((await cookies()).get(UCOOKIE)?.value), res = NextResponse.json({ user: r.user }, { headers: { 'Cache-Control': 'no-store' } });
  if (r.user && r.legacy) await startSession(req, res, r.user); // upgrade an old 30-day cookie to a persistent server-side session
  else if (r.user && r.refresh) res.cookies.set(UCOOKIE, r.refresh, { httpOnly: true, secure: new URL(req.url).protocol === 'https:', sameSite: 'lax', path: '/', maxAge: 10 * 365 * 86400 }); // rolling refresh of the cookie lifetime
  return res;
}
