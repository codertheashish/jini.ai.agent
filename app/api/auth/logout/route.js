import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { sameOrigin } from '@/lib/auth';
import { UCOOKIE, endSession } from '@/lib/session';
export async function POST(req) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin' }, { status: 403 });
  await endSession((await cookies()).get(UCOOKIE)?.value);
  const res = NextResponse.json({ ok: true }); res.cookies.set(UCOOKIE, '', { path: '/', maxAge: 0 }); return res;
}
