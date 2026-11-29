import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { readUserToken, UCOOKIE } from '@/lib/session';
import { isDisabled } from '@/lib/audit';
export async function GET() {
  let user = readUserToken((await cookies()).get(UCOOKIE)?.value); if (user && (await isDisabled(user.email))) user = null; // deactivated accounts lose their session
  return NextResponse.json({ user }, { headers: { 'Cache-Control': 'no-store' } });
}
