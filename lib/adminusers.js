import { cmd } from './redis';
export async function scanUsers() { // one-time/rebuild: finds accounts created before the user index existed
  let cur = '0', n = 0;
  do { const r = await cmd(['SCAN', cur, 'MATCH', 'user:*', 'COUNT', 500]); cur = String(r[0]); const keys = r[1] || []; if (keys.length) await cmd(['SADD', 'idx:users', ...keys.map((k) => k.slice(5))]); n += keys.length; } while (cur !== '0' && n < 20000);
  return n;
}
export async function mget(keys) { const out = []; for (let i = 0; i < keys.length; i += 200) out.push(...(await cmd(['MGET', ...keys.slice(i, i + 200)]))); return out; }
export async function loadUsers() {
  let emails = await cmd(['SMEMBERS', 'idx:users']); if (!emails.length) { await scanUsers(); emails = await cmd(['SMEMBERS', 'idx:users']); }
  const recs = await mget(emails.map((e) => 'user:' + e)), last = await mget(emails.map((e) => 'last:' + e)), cnt = await mget(emails.map((e) => 'lc:' + e)), dis = new Set(await cmd(['SMEMBERS', 'idx:disabled']));
  return emails.map((e, i) => { const r = recs[i] ? JSON.parse(recs[i]) : {}; return { email: e, name: r.name || '', method: r.hash ? 'email' : 'google', created: r.at || 0, disabled: dis.has(e), lastLogin: Number(last[i]) || 0, logins: Number(cnt[i]) || 0 }; });
}
