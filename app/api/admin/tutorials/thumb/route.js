import { NextResponse } from 'next/server';
import { guard, bad } from '@/lib/adminapi';
import { cmd } from '@/lib/redis';
import { adminLog } from '@/lib/audit';
import { loadTutorials, saveTutorials } from '@/lib/tutorials';
const MAX = 400 * 1024; // thumbnails are small; the admin form shrinks them in the browser first
function sniff(b) {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}
export async function POST(req) { // upload or replace a thumbnail
  const g = await guard(req, true); if (g) return g;
  try {
    const fd = await req.formData(), id = String(fd.get('id') || ''), f = fd.get('file'); if (!f || typeof f === 'string') return bad('Choose an image.');
    if (f.size > MAX) return bad('Thumbnail must be under 400 KB.'); const buf = Buffer.from(await f.arrayBuffer()), type = sniff(buf); if (!type || f.type !== type) return bad('Only real PNG, JPG or WebP images are allowed.');
    const d = await loadTutorials(), i = d.items.findIndex((t) => t.id === id); if (i < 0) return bad('Tutorial not found.', 404);
    await cmd(['SET', 'tutthumb:' + id, JSON.stringify({ type, b64: buf.toString('base64') })]); d.items[i].thumbAt = Date.now(); await saveTutorials(d); await adminLog(req, 'tutorial.thumbnail', id);
    return NextResponse.json({ ok: true, thumbAt: d.items[i].thumbAt });
  } catch { return bad('Service unavailable.', 502); }
}
export async function DELETE(req) {
  const g = await guard(req, true); if (g) return g; const id = new URL(req.url).searchParams.get('id') || '';
  try { const d = await loadTutorials(), i = d.items.findIndex((t) => t.id === id); if (i < 0) return bad('Tutorial not found.', 404); await cmd(['DEL', 'tutthumb:' + id]); delete d.items[i].thumbAt; await saveTutorials(d); return NextResponse.json({ ok: true }); } catch { return bad('Service unavailable.', 502); }
}
