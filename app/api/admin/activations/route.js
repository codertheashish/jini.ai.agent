import { NextResponse } from 'next/server';
import { guard, bad } from '@/lib/adminapi';
import { cmd } from '@/lib/redis';
import { adminLog } from '@/lib/audit';
import { listActivations, revoke, legacyManual } from '@/lib/activation';
export async function GET(req) {
  const g = await guard(req); if (g) return g; const p = new URL(req.url).searchParams;
  try { const rows = await listActivations(p.get('q') || '', p.get('status') || ''), all = await listActivations(); const n = (s) => all.filter((r) => r.status === s).length;
    return NextResponse.json({ rows, counts: { issued: n('issued'), activated: n('activated'), rejected: n('rejected'), expired: n('expired'), revoked: n('revoked') + n('superseded'), unstamped: all.filter((r) => r.stamped === false).length }, manual: await legacyManual(), manualForced: process.env.LEGACY_MANUAL_ACTIVATION === '1' }); } catch { return bad('Service unavailable.', 502); }
}
export async function POST(req) {
  const g = await guard(req, true); if (g) return g; const b = await req.json().catch(() => ({}));
  try {
    if (b.action === 'revoke') { if (b.confirm !== true) return bad('Confirmation required.'); const r = await revoke(String(b.id || '')); if (!r) return bad('Not found.', 404); await adminLog(req, 'activation.revoke', r.email, r.id); return NextResponse.json({ ok: true }); }
    if (b.action === 'set_manual') { if (b.confirm !== true) return bad('Confirmation required.'); await cmd(['SET', 'cfg:legacy_activation', b.on === true ? '1' : '0']); await adminLog(req, 'activation.manual_code', '', b.on === true ? 'ON' : 'OFF'); return NextResponse.json({ ok: true }); }
    return bad('Unknown action.');
  } catch { return bad('Service unavailable.', 502); }
}
