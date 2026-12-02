import { NextResponse } from 'next/server';
import { guard, bad } from '@/lib/adminapi';
import { cmd } from '@/lib/redis';
import { adminLog } from '@/lib/audit';
import { sanitize, loadDoc, ensureBackup, publishDraft, EMPTY } from '@/lib/cmsContent';
import site from '@/content/site.json';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export async function GET(req) {
  const g = await guard(req); if (g) return g;
  try {
    const [draft, published] = [await loadDoc('draft'), await loadDoc('pub')], snaps = ((await cmd(['LRANGE', 'cms:content:snaps', 0, 29])) || []).map((x) => JSON.parse(x));
    if (new URL(req.url).searchParams.get('export') === '1') {
      const backup = await cmd(['GET', 'cms:backup:initial']);
      return new NextResponse(JSON.stringify({ exportedAt: Date.now(), published, draft, snapshots: snaps, originalBackup: backup ? JSON.parse(backup) : null, siteJson: site, sections: JSON.parse((await cmd(['GET', 'cms:sections'])) || 'null'), plans: JSON.parse((await cmd(['GET', 'plans:config'])) || 'null') }, null, 2), { headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="jini-content-backup.json"' } });
    }
    return NextResponse.json({ draft, published, dirty: !same(draft, published), snapshots: snaps.map((s) => s.t), defaultsDownloads: site.downloads || {} });
  } catch { return bad('Service unavailable.', 502); }
}
// Save draft. Does NOT change the live website.
export async function PUT(req) {
  const g = await guard(req, true); if (g) return g; const b = await req.json().catch(() => ({})), r = sanitize(b.doc); if (r.error) return bad(r.error);
  try { await ensureBackup(); await cmd(['SET', 'cms:content:draft', JSON.stringify(r.doc)]); await adminLog(req, 'content.save_draft', '', Object.keys(r.doc.text).length + ' text overrides'); return NextResponse.json({ ok: true, doc: r.doc }); } catch { return bad('Service unavailable.', 502); }
}
export async function POST(req) { // publish | discard | restore
  const g = await guard(req, true); if (g) return g; const b = await req.json().catch(() => ({}));
  try {
    if (b.action === 'publish') { if (b.confirm !== true) return bad('Confirmation required.'); await ensureBackup(); await publishDraft(); await adminLog(req, 'content.publish'); return NextResponse.json({ ok: true }); }
    if (b.action === 'discard') { await cmd(['SET', 'cms:content:draft', JSON.stringify(await loadDoc('pub'))]); await adminLog(req, 'content.discard_draft'); return NextResponse.json({ ok: true }); }
    if (b.action === 'restore') { // loads an older published version (or the original defaults) into the draft; publish it to make it live
      let doc; if (b.index === 'original') doc = EMPTY(); else { const raw = ((await cmd(['LRANGE', 'cms:content:snaps', Number(b.index), Number(b.index)])) || [])[0]; if (!raw) return bad('Version not found.', 404); doc = JSON.parse(raw).doc; }
      await cmd(['SET', 'cms:content:draft', JSON.stringify(doc)]); await adminLog(req, 'content.restore_to_draft', String(b.index)); return NextResponse.json({ ok: true, doc });
    }
    return bad('Unknown action.');
  } catch { return bad('Service unavailable.', 502); }
}
