import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { guard, bad } from '@/lib/adminapi';
import { getSections, saveSections } from '@/lib/cms';
import { adminLog } from '@/lib/audit';
const okUrl = (u) => !u || /^https:\/\/\S+$/i.test(u) || /^\/(?!\/)\S*$/.test(u);
function clean(b) {
  const title = String(b.title || '').trim().slice(0, 120), body = String(b.body || '').trim().slice(0, 4000), buttonText = String(b.buttonText || '').trim().slice(0, 40), buttonUrl = String(b.buttonUrl || '').trim().slice(0, 300);
  const image = String(b.image || '').trim().slice(0, 300), imageAlt = String(b.imageAlt || '').trim().slice(0, 160), vm = String(b.video || '').trim().match(/^https:\/\/(?:www\.youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/), videoId = vm ? vm[1] : '';
  if (image && !okUrl(image)) return { error: 'The image must be a https:// link or an uploaded /uploads/ path.' }; if (String(b.video || '').trim() && !videoId) return { error: 'Enter a valid YouTube link.' };
  if (!title) return { error: 'Title is required.' }; if (!okUrl(buttonUrl)) return { error: 'The button link must start with https:// or /' }; if (buttonText && !buttonUrl) return { error: 'Add a link for the button.' };
  return { v: { title, body, buttonText, buttonUrl, image, imageAlt, videoId, video: videoId ? 'https://youtu.be/' + videoId : '' } };
}
export async function GET(req) { const g = await guard(req); if (g) return g; return NextResponse.json({ sections: await getSections() }); }
export async function POST(req) { // create a custom section
  const g = await guard(req, true); if (g) return g; const c = clean(await req.json().catch(() => ({}))); if (c.error) return bad(c.error);
  try { const a = await getSections(); a.push({ id: 'c_' + crypto.randomBytes(5).toString('hex'), type: 'custom', enabled: false, ...c.v }); await saveSections(a); await adminLog(req, 'section.create', c.v.title); return NextResponse.json({ sections: a }); } catch { return bad('Service unavailable.', 502); }
}
export async function PUT(req) { // update | toggle | move
  const g = await guard(req, true); if (g) return g; const b = await req.json().catch(() => ({}));
  try {
    const a = await getSections(), i = a.findIndex((s) => s.id === b.id); if (i < 0) return bad('Section not found.', 404); const s = a[i];
    if (b.action === 'toggle') { s.enabled = !!b.enabled; await adminLog(req, s.enabled ? 'section.enable' : 'section.disable', s.title); }
    else if (b.action === 'move') { const j = i + (b.dir === -1 ? -1 : 1); if (j < 0 || j >= a.length) return bad('Cannot move further.'); [a[i], a[j]] = [a[j], a[i]]; await adminLog(req, 'section.reorder', s.title, b.dir === -1 ? 'moved up' : 'moved down'); }
    else if (b.action === 'update') { if (s.type !== 'custom') return bad('Built-in sections can only be enabled, disabled or reordered.'); const c = clean(b); if (c.error) return bad(c.error); Object.assign(s, c.v); await adminLog(req, 'section.update', s.title); }
    else return bad('Unknown action.');
    await saveSections(a); return NextResponse.json({ sections: a });
  } catch { return bad('Service unavailable.', 502); }
}
export async function DELETE(req) {
  const g = await guard(req, true); if (g) return g; const u = new URL(req.url).searchParams;
  if (u.get('confirm') !== 'true') return bad('Confirmation required.');
  try { const a = await getSections(), s = a.find((x) => x.id === u.get('id')); if (!s) return bad('Section not found.', 404); if (s.type !== 'custom') return bad('Built-in sections cannot be deleted. Disable them instead.'); const n = a.filter((x) => x.id !== s.id); await saveSections(n); await adminLog(req, 'section.delete', s.title); return NextResponse.json({ sections: n }); } catch { return bad('Service unavailable.', 502); }
}
