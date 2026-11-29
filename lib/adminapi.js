import { NextResponse } from 'next/server';
import { isAdmin, sameOrigin } from './auth';
import { dbReady, cmd } from './redis';
export const bad = (m, s = 400) => NextResponse.json({ error: m }, { status: s });
// Every admin API route starts here: valid admin session, same-origin for writes, database configured.
export async function guard(req, write = false) {
  if (!(await isAdmin())) return bad('Unauthorized', 401);
  if (write && !sameOrigin(req)) return bad('Bad origin', 403);
  if (!dbReady()) return bad('Database not configured.', 503);
  return null;
}
export const page = (rows, u, dflt = 15) => { const size = Math.min(100, Math.max(5, Number(u.get('size')) || dflt)), total = rows.length, pages = Math.max(1, Math.ceil(total / size)), p = Math.min(pages, Math.max(1, Number(u.get('page')) || 1)); return { rows: rows.slice((p - 1) * size, p * size), total, page: p, pages }; };
export const lrange = async (k) => (await cmd(['LRANGE', k, 0, -1])).map((x) => JSON.parse(x));
