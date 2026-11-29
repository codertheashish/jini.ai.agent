import { NextResponse } from 'next/server';
import { guard, bad, page, lrange } from '@/lib/adminapi';
export async function GET(req) {
  const g = await guard(req); if (g) return g;
  try { return NextResponse.json(page(await lrange('log:admin'), new URL(req.url).searchParams, 20)); } catch { return bad('Service unavailable.', 502); }
}
