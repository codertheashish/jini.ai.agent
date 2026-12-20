import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/auth';
import { currentUser, revokeAllSessions, startSession } from '@/lib/session';
import { dbReady, resolveUser, checkPw, hashPw, saveUser } from '@/lib/users';
import { hit } from '@/lib/trial';
import { validatePassword } from '@/lib/passwordRules';
const err = (m, s = 400, x = {}) => NextResponse.json({ error: m, ...x }, { status: s });
// Signed-in visitors set or change their password. Accounts that have none yet (Google or older accounts) can add one with no current password,
// because being signed in already proves who they are. Accounts that have one must give it.
export async function GET() {
  const u = await currentUser(); if (!u) return err('Please sign in first.', 401); if (!dbReady()) return NextResponse.json({ hasPassword: false });
  try { const { user } = await resolveUser(u.email); return NextResponse.json({ hasPassword: !!user?.hash }, { headers: { 'Cache-Control': 'no-store' } }); } catch { return NextResponse.json({ hasPassword: false }); }
}
export async function POST(req) {
  if (!sameOrigin(req)) return err('Bad origin', 403);
  const u = await currentUser(); if (!u) return err('Please sign in first.', 401); if (!dbReady()) return err('Not available right now.', 503);
  let b; try { b = await req.json(); } catch { return err('Invalid request.'); }
  const v = validatePassword(b?.newPassword); if (!v.ok) return err('Please choose a stronger password.', 400, { fields: { newPassword: v.errors } });
  try {
    if (await hit('rl:setpw:' + u.email, 10, 3600)) return err('Too many attempts. Please try again later.', 429);
    const { user } = await resolveUser(u.email); if (!user) return err('Account not found.', 404);
    if (user.hash && !checkPw(String(b.currentPassword || ''), user.hash)) return err('Your current password is incorrect.', 400, { fields: { currentPassword: 'Your current password is incorrect.' } });
    const next = { ...user, hash: hashPw(b.newPassword), passwordSetAt: Date.now() }; delete next.passwordClearedAt; await saveUser(u.email, next);
    await revokeAllSessions(u.email); // a new password signs out every other browser
    const res = NextResponse.json({ ok: true, hadPassword: !!user.hash }); await startSession(req, res, { email: u.email, name: user.name || u.name }); return res; // keep THIS browser signed in
  } catch { return err('Could not save the password. Please try again.', 502); }
}
