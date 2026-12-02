import { NextResponse } from 'next/server';
import { cmd, dbReady } from '@/lib/redis';
import { isAdmin } from '@/lib/auth';
import { loadTutorials } from '@/lib/tutorials';
// Public thumbnail image. Only PUBLISHED tutorials' thumbnails are served (an admin can also preview drafts).
export async function GET(req, { params }) {
  const id = String((await params).id || ''); if (!dbReady() || !/^[0-9a-f]{12}$/.test(id)) return new NextResponse(null, { status: 404 });
  try {
    const t = (await loadTutorials()).items.find((x) => x.id === id); if (!t || !t.thumbAt || (!t.published && !(await isAdmin()))) return new NextResponse(null, { status: 404 });
    const v = await cmd(['GET', 'tutthumb:' + id]); if (!v) return new NextResponse(null, { status: 404 }); const { type, b64 } = JSON.parse(v);
    return new NextResponse(Buffer.from(b64, 'base64'), { headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': t.published ? 'public, max-age=86400' : 'private, no-store', 'Content-Security-Policy': "default-src 'none'" } });
  } catch { return new NextResponse(null, { status: 502 }); }
}
