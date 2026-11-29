import { NextResponse } from 'next/server';
import { guard, bad, lrange } from '@/lib/adminapi';
import { loadUsers } from '@/lib/adminusers';
import { sheetStatus } from '@/lib/sheets';
export async function GET(req) {
  const g = await guard(req); if (g) return g;
  try {
    const users = await loadUsers(), ev = await lrange('log:logins'), now = Date.now(), D = 864e5, d1 = ev.filter((e) => e.t > now - D), d7 = ev.filter((e) => e.t > now - 7 * D), ok7 = d7.filter((e) => e.ok);
    const inactive = users.filter((u) => u.disabled).length;
    return NextResponse.json({
      users: { total: users.length, active: users.length - inactive, inactive, new7: users.filter((u) => u.created > now - 7 * D).length, signedIn30: users.filter((u) => u.lastLogin > now - 30 * D).length },
      logins: { ok24: d1.filter((e) => e.ok).length, fail24: d1.filter((e) => !e.ok).length, ok7: ok7.length, fail7: d7.length - ok7.length, unique7: new Set(ok7.map((e) => e.email)).size, google7: ok7.filter((e) => e.method === 'google').length, email7: ok7.filter((e) => e.method === 'email').length },
      recent: ev.slice(0, 10), sheets: await sheetStatus(),
    });
  } catch { return bad('Service unavailable.', 502); }
}
