import { NextResponse } from 'next/server';
import { guard, bad } from '@/lib/adminapi';
import { cmd } from '@/lib/redis';
import { adminLog } from '@/lib/audit';
import { listActivations, revoke, legacyManual } from '@/lib/activation';
import { getSub, hasAccess } from '@/lib/payments';
import { getJ } from '@/lib/trial';
import { getDevice } from '@/lib/devicemeta';
export async function GET(req) {
  const g = await guard(req); if (g) return g; const p = new URL(req.url).searchParams;
  try { const rows = await listActivations(p.get('q') || '', p.get('status') || ''), all = await listActivations(); const n = (s) => all.filter((r) => r.status === s).length;
    const subs = {}; for (const e of new Set(rows.map((r) => r.email))) { const s = await getSub(e); if (s) subs[e] = { plan: s.plan, kind: s.kind, status: s.status, active: hasAccess(s), currentEnd: s.kind === 'lifetime' ? null : s.currentEnd || null }; }
    const accts = {}; for (const e of new Set(rows.map((r) => r.email))) { const a = await getJ('acct:' + e); if (a?.deviceId) { const dv = await getDevice(a.deviceId); accts[e] = { activated: true, at: dv?.activatedAt || a.deviceAt || null, device: dv?.name || a.deviceId.slice(0, 8) }; } } // accounts that already launched and activated
    return NextResponse.json({ accts, subs, rows, counts: { issued: n('issued'), activated: n('activated'), rejected: n('rejected'), expired: n('expired'), revoked: n('revoked') + n('superseded'), unstamped: all.filter((r) => r.stamped === false).length }, manual: await legacyManual(), manualForced: process.env.LEGACY_MANUAL_ACTIVATION === '1' }); } catch { return bad('Service unavailable.', 502); }
}
export async function POST(req) {
  const g = await guard(req, true); if (g) return g; const b = await req.json().catch(() => ({}));
  try {
    if (b.action === 'revoke') { if (b.confirm !== true) return bad('Confirmation required.'); const r = await revoke(String(b.id || '')); if (!r) return bad('Not found.', 404); await adminLog(req, 'activation.revoke', r.email, r.id); return NextResponse.json({ ok: true }); }
    if (b.action === 'set_manual') { if (b.confirm !== true) return bad('Confirmation required.'); await cmd(['SET', 'cfg:legacy_activation', b.on === true ? '1' : '0']); await adminLog(req, 'activation.manual_code', '', b.on === true ? 'ON' : 'OFF'); return NextResponse.json({ ok: true }); }
    return bad('Unknown action.');
  } catch { return bad('Service unavailable.', 502); }
}
