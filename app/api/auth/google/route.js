import { NextResponse } from 'next/server';
import crypto from 'crypto';
export async function GET(req) {
  const o = new URL(req.url).origin, id = process.env.GOOGLE_CLIENT_ID;
  if (!id || !process.env.GOOGLE_CLIENT_SECRET) return NextResponse.redirect(o + '/login?error=google-not-set');
  const state = crypto.randomBytes(16).toString('hex'), u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search = new URLSearchParams({ client_id: id, redirect_uri: o + '/api/auth/google/callback', response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' }).toString();
  const secureCookie = new URL(req.url).protocol === 'https:';
const res = NextResponse.redirect(u);
res.cookies.set('g_state', state, {
  httpOnly: true,
  secure: secureCookie,
  sameSite: 'lax',
  path: '/',
  maxAge: 600
});
  const nx = new URL(req.url).searchParams.get('next') || '/';
  res.cookies.set('g_next', /^\/(?!\/)/.test(nx) ? nx : '/', { httpOnly: true, secure: new URL(req.url).protocol === 'https:', sameSite: 'lax', path: '/', maxAge: 600 }); return res;
}
