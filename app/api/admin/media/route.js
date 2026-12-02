import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { guard, bad } from '@/lib/adminapi';
import { put } from '@/lib/github';
import { adminLog } from '@/lib/audit';
const MAX = 4 * 1024 * 1024; // Vercel request limit is ~4.5MB
function sniff(b) { // magic bytes decide the real type
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return ['image/png', 'png'];
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['image/jpeg', 'jpg'];
  if (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') return ['image/webp', 'webp'];
  return null;
}
// Uploads an image for banners / sections through the existing GitHub integration. Returns the site path to paste into a section.
// The file is committed to public/uploads, so it becomes available after Vercel's automatic redeploy (about a minute).
export async function POST(req) {
  const g = await guard(req, true); if (g) return g;
  try {
    const f = (await req.formData()).get('file'); if (!f || typeof f === 'string') return bad('Choose an image.'); if (f.size > MAX) return bad('Image must be under 4 MB.');
    const buf = Buffer.from(await f.arrayBuffer()), t = sniff(buf); if (!t || f.type !== t[0]) return bad('Only real PNG, JPG or WebP images are allowed.');
    const id = crypto.randomBytes(6).toString('hex'), path = `public/uploads/${id}.${t[1]}`;
    await put(path, buf.toString('base64'), `Add media ${id}`); await adminLog(req, 'media.upload', id);
    return NextResponse.json({ ok: true, url: `/uploads/${id}.${t[1]}` });
  } catch (e) { return bad(e.message || 'Upload failed.', 502); }
}
