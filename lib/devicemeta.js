import { cmd } from './redis';
// What the Admin panel shows about a device: name, platform, app version, first activation, last contact and usage.
// DISPLAY ONLY. It is never used to decide access; that comes from the account, trial and payment records.
const K = (id) => 'devmeta:' + id, clean = (s, n) => String(s ?? '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, n), J = (x) => { try { return x ? JSON.parse(x) : null; } catch { return null; } };
export const platformOf = (os) => (/win/i.test(os || '') ? 'Windows' : /mac|darwin|os\s?x/i.test(os || '') ? 'macOS' : /linux|ubuntu|debian|fedora/i.test(os || '') ? 'Linux' : os ? String(os).slice(0, 20) : '');
export const getDevice = async (id) => (id ? J(await cmd(['GET', K(id)]).catch(() => null)) : null);
// Merges what the app told us. Writes at most every 5 minutes unless something changed, so frequent status polls cost almost nothing.
export async function noteDevice(id, info = {}, { activated = false, via = '' } = {}) {
  if (!id) return null; const old = (await getDevice(id)) || {}, now = Date.now(), next = { ...old }; let changed = false;
  const f = { name: clean(info.name ?? info.deviceName, 60), os: clean(info.os, 40), appVersion: clean(info.appVersion, 20) };
  for (const k of Object.keys(f)) if (f[k] && f[k] !== old[k]) { next[k] = f[k]; changed = true; }
  if (activated && !old.activatedAt) { next.activatedAt = now; next.via = via; changed = true; }
  if (!old.firstSeen) { next.firstSeen = now; changed = true; }
  if (!old.lastSeen || now - old.lastSeen > 5 * 60e3 || changed) { next.lastSeen = now; changed = true; }
  if (changed) await cmd(['SET', K(id), JSON.stringify(next)]); return next;
}
// Optional usage reports from the app: how many conversations / messages since the last report. Kept as totals plus the last 30 days.
export async function addUsage(id, { conversations = 0, messages = 0 } = {}) {
  const old = (await getDevice(id)) || {}, now = new Date(), day = now.toISOString().slice(0, 10), u = old.usage || { conversations: 0, messages: 0, days: {} };
  u.conversations += conversations; u.messages += messages; u.days[day] = { c: (u.days[day]?.c || 0) + conversations, m: (u.days[day]?.m || 0) + messages };
  for (const d of Object.keys(u.days).sort().slice(0, -30)) delete u.days[d]; // keep 30 days
  const next = { ...old, usage: u, lastUsageAt: now.getTime(), lastSeen: now.getTime(), firstSeen: old.firstSeen || now.getTime() }; await cmd(['SET', K(id), JSON.stringify(next)]); return next;
}
