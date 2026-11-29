import crypto from 'crypto';
import { cmd } from './redis';
import { mget } from './adminusers';
import { stateOf } from './trial';
// Google Sheets via a service account (server only). Credentials live in env vars and never reach the browser.
const cfg = () => ({ email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL, key: (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'), id: process.env.GOOGLE_SHEET_ID, tokenUrl: process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token', base: process.env.GOOGLE_SHEETS_BASE || 'https://sheets.googleapis.com/v4/spreadsheets' });
export const sheetsConfigured = () => { const c = cfg(); return !!(c.email && c.key && c.id); };
const HEAD = { Logins: ['Time (UTC)', 'Name', 'Email', 'Method', 'Status', 'Reason', 'IP'], Events: ['Time (UTC)', 'Event', 'By', 'Target', 'Details'] };
let tok = { v: '', exp: 0 };
async function token(c) {
  if (tok.v && tok.exp > Date.now() + 60000) return tok.v;
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
  const un = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: c.email, scope: 'https://www.googleapis.com/auth/spreadsheets', aud: c.tokenUrl, iat: now, exp: now + 3600 });
  const jwt = un + '.' + crypto.createSign('RSA-SHA256').update(un).sign(c.key, 'base64url');
  const r = await fetch(c.tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }), signal: AbortSignal.timeout(5000) });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.access_token) throw new Error('Google auth failed (' + r.status + ')');
  tok = { v: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 }; return tok.v;
}
async function append(tab, rows) {
  const c = cfg(), h = { Authorization: 'Bearer ' + (await token(c)), 'Content-Type': 'application/json' };
  const post = (u, body) => fetch(u, { method: 'POST', headers: h, body: JSON.stringify(body), signal: AbortSignal.timeout(6000) });
  const url = `${c.base}/${c.id}/values/${encodeURIComponent(tab + '!A1')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
  let r = await post(url, { values: rows });
  if (r.status === 400 && HEAD[tab]) { // tab missing: create it with a header row, then retry once
    if ((await post(`${c.base}/${c.id}:batchUpdate`, { requests: [{ addSheet: { properties: { title: tab } } }] })).ok) { await post(url, { values: [HEAD[tab]] }); r = await post(url, { values: rows }); }
  }
  if (!r.ok) throw new Error('Sheets error ' + r.status);
}
// Never throws. A failed row is queued in Redis so the admin can retry; website login is never affected.
export async function sheet(tab, row) {
  if (!sheetsConfigured()) return;
  try { await append(tab, [row]); } catch (e) {
    try { await cmd(['LPUSH', 'sheet:failed', JSON.stringify({ tab, row })]); await cmd(['LTRIM', 'sheet:failed', 0, 499]); await cmd(['SET', 'sheet:lasterr', String(e.message).slice(0, 120)]); } catch {}
  }
}
export async function retryFailed() {
  const items = (await cmd(['LRANGE', 'sheet:failed', 0, -1])).map((x) => JSON.parse(x)).reverse(), keep = []; let sent = 0;
  for (const it of items) { try { await append(it.tab, [it.row]); sent++; } catch { keep.push(it); } }
  await cmd(['DEL', 'sheet:failed']); for (const it of keep.reverse()) await cmd(['LPUSH', 'sheet:failed', JSON.stringify(it)]);
  if (!keep.length) await cmd(['DEL', 'sheet:lasterr']); return { sent, remaining: keep.length };
}
export async function testSheet() { try { await append('Events', [[new Date().toISOString().replace('T', ' ').slice(0, 19), 'sheets.test', 'admin', '', 'Connection test']]); return { ok: true }; } catch (e) { return { ok: false, error: String(e.message).slice(0, 120) }; } }
export async function sheetStatus() { try { return { configured: sheetsConfigured(), failed: await cmd(['LLEN', 'sheet:failed']), lastError: (await cmd(['GET', 'sheet:lasterr'])) || '' }; } catch { return { configured: sheetsConfigured(), failed: 0, lastError: '' }; } }

// ---- Plan-wise lists. The tabs are rewritten from the live records, so they always show who is where right now. ----
const iso = (t) => (t ? new Date(t).toISOString().replace('T', ' ').slice(0, 19) : '');
const PLAN_TAB = { monthly: 'Monthly', yearly: 'Yearly', lifetime: 'Lifetime' };
const HEADS = { 'Free Trial': ['Email', 'Name', 'Status', 'Trial started (UTC)', 'Trial expires (UTC)', 'Days left'], 'Plan not set': ['Email', 'Name', 'Plan', 'Subscribed since (UTC)', 'Trial started (UTC)'] };
for (const t of Object.values(PLAN_TAB)) HEADS[t] = HEADS['Plan not set'];
async function replaceTab(tab, rows) {
  const c = cfg(), h = { Authorization: 'Bearer ' + (await token(c)), 'Content-Type': 'application/json' };
  const call = (u, body, method = 'POST') => fetch(u, { method, headers: h, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  await call(`${c.base}/${c.id}:batchUpdate`, { requests: [{ addSheet: { properties: { title: tab } } }] }); // fails harmlessly if the tab already exists
  const clr = await call(`${c.base}/${c.id}/values/${encodeURIComponent(tab + '!A1:Z5000')}:clear`, {}); if (!clr.ok) throw new Error('Sheets error ' + clr.status);
  const r = await call(`${c.base}/${c.id}/values/${encodeURIComponent(tab + '!A1')}?valueInputOption=RAW`, { values: rows }, 'PUT'); if (!r.ok) throw new Error('Sheets error ' + r.status);
}
export async function syncPlanSheets() {
  if (!sheetsConfigured()) return { ok: false, error: 'Google Sheets is not configured.' };
  try {
    const emails = await cmd(['SMEMBERS', 'idx:accts']), accts = (await mget(emails.map((e) => 'acct:' + e))).map((x) => (x ? JSON.parse(x) : null)), users = await mget(emails.map((e) => 'user:' + e));
    const g = { 'Free Trial': [], Monthly: [], Yearly: [], Lifetime: [], 'Plan not set': [] };
    emails.forEach((e, i) => {
      const a = accts[i]; if (!a) return; const name = users[i] ? JSON.parse(users[i]).name || '' : '', st = stateOf(a);
      if (a.subscription === 'active') g[PLAN_TAB[a.plan] || 'Plan not set'].push([e, name, a.plan || 'not set', iso(a.subAt), iso(a.start)]);
      else g['Free Trial'].push([e, name, st.state === 'trial_active' ? 'Active' : st.state === 'trial_expired' ? 'Expired' : 'No trial (device already used)', iso(a.start), iso(a.expiry), st.state === 'trial_active' ? st.daysLeft : 0]);
    });
    for (const [tab, rows] of Object.entries(g)) if (tab !== 'Plan not set' || rows.length) await replaceTab(tab, [HEADS[tab], ...rows]);
    return { ok: true, counts: Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v.length])) };
  } catch (e) { return { ok: false, error: String(e.message).slice(0, 120) }; }
}
// Direct links (with the tab id) so the admin panel can open each tab; falls back to the sheet itself.
export async function sheetLinks() {
  if (!sheetsConfigured()) return null;
  const c = cfg(), names = { logins: 'Logins', trial: 'Free Trial', monthly: 'Monthly', yearly: 'Yearly', lifetime: 'Lifetime', events: 'Events' }, gids = {};
  try { const r = await fetch(`${c.base}/${c.id}?fields=sheets.properties(sheetId,title)`, { headers: { Authorization: 'Bearer ' + (await token(c)) }, signal: AbortSignal.timeout(4000) }); if (r.ok) for (const s of (await r.json()).sheets || []) gids[s.properties.title] = s.properties.sheetId; } catch {}
  return Object.fromEntries(Object.entries(names).map(([k, t]) => [k, { url: `https://docs.google.com/spreadsheets/d/${c.id}/edit` + (gids[t] != null ? '#gid=' + gids[t] : ''), exists: t in gids }]));
}
