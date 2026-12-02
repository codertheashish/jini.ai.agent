import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { guard, bad } from '@/lib/adminapi';
import { cmd } from '@/lib/redis';
import { adminLog } from '@/lib/audit';
import { loadTutorials, saveTutorials, sanitizeItem, legacyTutorials } from '@/lib/tutorials';
const out = (d) => NextResponse.json({ categories: d.categories, items: d.items, legacy: legacyTutorials().filter((t) => !(d.imported || []).includes(t.legacyId)) });
export async function GET(req) { const g = await guard(req); if (g) return g; try { return out(await loadTutorials()); } catch { return bad('Service unavailable.', 502); } }
// One endpoint for every change: create | update | toggle | move | delete | import_legacy | add_category | remove_category
export async function POST(req) {
  const g = await guard(req, true); if (g) return g; const b = await req.json().catch(() => ({}));
  try {
    const d = await loadTutorials(), find = () => d.items.findIndex((t) => t.id === b.id), now = Date.now();
    switch (b.action) {
      case 'create': { const r = sanitizeItem(b, d.categories); if (r.error) return bad(r.error); if (d.items.length >= 300) return bad('Tutorial limit reached.'); const t = { id: crypto.randomBytes(6).toString('hex'), ...r.v, createdAt: now, updatedAt: now }; d.items.unshift(t); await saveTutorials(d); await adminLog(req, 'tutorial.create', t.id, t.title); return NextResponse.json({ ...(await out(d).json()), id: t.id }); }
      case 'update': { const i = find(); if (i < 0) return bad('Tutorial not found.', 404); const r = sanitizeItem(b, d.categories); if (r.error) return bad(r.error); d.items[i] = { ...d.items[i], ...r.v, updatedAt: now }; await saveTutorials(d); await adminLog(req, 'tutorial.update', b.id, r.v.title); return out(d); }
      case 'toggle': { const i = find(); if (i < 0) return bad('Tutorial not found.', 404); d.items[i].published = b.published === true; d.items[i].updatedAt = now; await saveTutorials(d); await adminLog(req, d.items[i].published ? 'tutorial.publish' : 'tutorial.unpublish', b.id, d.items[i].title); return out(d); }
      case 'move': { const i = find(), j = i + (b.dir === 'up' ? -1 : 1); if (i < 0 || j < 0 || j >= d.items.length) return bad('Cannot move.'); [d.items[i], d.items[j]] = [d.items[j], d.items[i]]; await saveTutorials(d); return out(d); }
      case 'delete': { if (b.confirm !== true) return bad('Confirmation required.'); const i = find(); if (i < 0) return bad('Tutorial not found.', 404); const [t] = d.items.splice(i, 1); await saveTutorials(d); await cmd(['DEL', 'tutthumb:' + t.id]); await adminLog(req, 'tutorial.delete', t.id, t.title); return out(d); }
      case 'import_legacy': { const old = legacyTutorials().filter((t) => !(d.imported || []).includes(t.legacyId)); for (const t of old) { if (!d.items.some((x) => x.videoId === t.videoId)) d.items.push({ id: crypto.randomBytes(6).toString('hex'), title: t.title, description: '', videoId: t.videoId, url: 'https://www.youtube.com/watch?v=' + t.videoId, category: d.categories[0], published: t.published, createdAt: now, updatedAt: now }); d.imported = [...(d.imported || []), t.legacyId]; } await saveTutorials(d); await adminLog(req, 'tutorial.import_legacy', '', old.length + ' imported'); return out(d); }
      case 'add_category': { const c = String(b.name || '').replace(/[<>]/g, '').trim().slice(0, 40); if (!c) return bad('Enter a category name.'); if (d.categories.length >= 20) return bad('Category limit reached.'); if (!d.categories.some((x) => x.toLowerCase() === c.toLowerCase())) d.categories.push(c); await saveTutorials(d); return out(d); }
      case 'remove_category': { if (b.confirm !== true) return bad('Confirmation required.'); if (d.items.some((t) => t.category === b.name)) return bad('Move or delete the tutorials in this category first.'); d.categories = d.categories.filter((c) => c !== b.name); await saveTutorials(d); return out(d); }
      default: return bad('Unknown action.');
    }
  } catch { return bad('Service unavailable.', 502); }
}
