import { NextResponse } from 'next/server';
import { guard } from '@/lib/adminapi';
import { PREVIEW_COOKIE } from '@/lib/cmsContent';
// POST (admin, same-origin): start preview of the unpublished draft. GET ?off=1: leave preview (only clears a cookie).
export async function POST(req) {
  const g = await guard(req, true); if (g) return g;
  const res = NextResponse.json({ ok: true }); res.cookies.set(PREVIEW_COOKIE, '1', { httpOnly: true, secure: new URL(req.url).protocol === 'https:', sameSite: 'lax', path: '/', maxAge: 3600 }); return res;
}
export async function GET(req) {
  const res = NextResponse.redirect(new URL('/admin', req.url)); res.cookies.set(PREVIEW_COOKIE, '', { path: '/', maxAge: 0 }); return res;
}
