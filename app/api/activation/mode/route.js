import { NextResponse } from 'next/server';
import { legacyManual } from '@/lib/activation';
// Public: tells the website whether to show the old "enter an 8-character code" screen (off by default; activation is automatic).
export async function GET() { return NextResponse.json({ manual: await legacyManual() }, { headers: { 'Cache-Control': 'no-store' } }); }
