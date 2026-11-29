import { NextResponse } from 'next/server';
import { guard, bad, page, lrange } from '@/lib/adminapi';
export async function GET(req) {
  const g = await guard(req); if (g) return g;
  try {
    const u = new URL(req.url).searchParams, email = (u.get('email') || '').toLowerCase(), q = (u.get('q') || '').toLowerCase().trim(), st = u.get('status') || 'all', me = u.get('method') || 'all';
    const rows = (await lrange(email ? 'log:u:' + email : 'log:logins')).filter((e) => (!q || `${e.email} ${e.name} ${e.ip}`.toLowerCase().includes(q)) && (st === 'all' || (st === 'success') === e.ok) && (me === 'all' || e.method === me));
    return NextResponse.json({ ...page(rows, u, 15), okCount: rows.filter((e) => e.ok).length, failCount: rows.filter((e) => !e.ok).length });
  } catch { return bad('Service unavailable.', 502); }
}
