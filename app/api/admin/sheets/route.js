import { NextResponse } from 'next/server';
import { guard, bad } from '@/lib/adminapi';
import { sheetStatus, testSheet, retryFailed, syncPlanSheets, sheetLinks } from '@/lib/sheets';
import { adminLog } from '@/lib/audit';
export async function GET(req) { const g = await guard(req); if (g) return g; return NextResponse.json({ ...(await sheetStatus()), links: await sheetLinks() }); }
export async function POST(req) {
  const g = await guard(req, true); if (g) return g;
  const { action } = await req.json().catch(() => ({}));
  try {
    if (action === 'test') return NextResponse.json(await testSheet());
    if (action === 'retry') { const r = await retryFailed(); await adminLog(req, 'sheets.retry', '', `${r.sent} sent, ${r.remaining} still failing`); return NextResponse.json(r); }
    if (action === 'sync') { const r = await syncPlanSheets(); await adminLog(req, 'sheets.sync', '', r.ok ? 'plan sheets refreshed' : r.error); return NextResponse.json(r); }
    return bad('Unknown action.');
  } catch { return bad('Service unavailable.', 502); }
}
