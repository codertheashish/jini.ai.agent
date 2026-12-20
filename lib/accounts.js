import { cmd } from './redis';
import { stateOf, nowMs } from './trial';
import { hasAccess } from './subaccess';
import { getDevice, platformOf } from './devicemeta';
// ONE accurate row per account for the Admin panel AND the Google Sheets. Everything is read from the real backend records; nothing comes from the browser.
// An account is listed if it exists anywhere: registered, downloaded the app, activated a device, or paid.
const J = (x) => { try { return x ? JSON.parse(x) : null; } catch { return null; } };
const PLAN = { monthly: 'Monthly', yearly: 'Yearly', lifetime: 'Lifetime' };
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const PCODE = { captured: 'Paid', partially_refunded: 'Partly refunded', refunded: 'Refunded', failed: 'Failed', amount_mismatch: 'Needs review' };
// Access / plan status: Trial Active, Trial Expired, Monthly Active, Yearly Active, Lifetime Active, Downloaded – Not Activated (+ expired/revoked variants).
export function accessOf(a, s, dls = [], now = nowMs()) {
  const st = a ? stateOf(a, now) : null, on = hasAccess(s, now), P = s ? PLAN[s.plan] || s.plan : '';
  if (s && on) return { code: 'subscribed', label: s.kind === 'lifetime' ? `${P} Active · never expires` : `${P} Active · until ${day(s.currentEnd)}${s.status === 'cancelling' ? ' (cancelled, ends then)' : ''}` };
  if (s) return s.status === 'refunded' ? { code: 'revoked', label: `${P} Revoked · refunded` } : s.status === 'cancelled' ? { code: 'revoked', label: `${P} Revoked · cancelled` } : { code: 'expired', label: `${P} Expired${s.currentEnd ? ' · ended ' + day(s.currentEnd) : ''}` };
  if (a && a.subscription === 'active' && st?.state === 'subscribed') return { code: 'subscribed', label: `${PLAN[a.plan] || a.plan || 'Plan'} Active · set by admin` };
  if (st?.state === 'trial_active') return { code: 'trial_active', label: `Trial Active · ${st.daysLeft} day${st.daysLeft === 1 ? '' : 's'} left` };
  if (st?.state === 'trial_expired') return { code: 'trial_expired', label: 'Trial Expired' };
  if (st?.state === 'no_trial') return { code: 'no_trial', label: 'No free trial · this device already used one' };
  if (dls.length) return { code: 'downloaded', label: 'Downloaded – Not Activated' };
  return { code: 'none', label: 'Registered · no plan yet' };
}
// First-launch / activation status of the account.
export function launchOf(a, s, dls, now = nowMs()) {
  if (a && a.deviceId) return { code: 'activated', label: 'Activated' };
  const d = dls[0];
  if (!d) return { code: s ? 'paid_no_download' : 'none', label: s ? 'Paid · not downloaded yet' : 'Not downloaded' };
  if (d.status === 'issued' && d.exp > now) return { code: 'waiting', label: 'Downloaded – Not Activated', detail: 'Waiting for first launch' };
  if (d.status === 'revoked' || d.status === 'superseded') return { code: 'revoked', label: 'Download revoked' };
  if (d.status === 'rejected') return { code: 'rejected', label: 'Activation rejected' };
  if (a && !a.deviceId) return { code: 'released', label: 'Device released' };
  return { code: 'download_expired', label: 'Downloaded – Not Activated', detail: 'Download link expired' };
}
const money = (m) => (m / 100);
async function build(email, flagged) {
  const [aRaw, uRaw, sRaw, dlIds, payIds] = await Promise.all([cmd(['GET', 'acct:' + email]), cmd(['GET', 'user:' + email]), cmd(['GET', 'sub:' + email]), cmd(['LRANGE', 'dl:user:' + email, 0, 9]), cmd(['LRANGE', 'pay:hist:' + email, 0, 49])]);
  const a = J(aRaw), u = J(uRaw), s = J(sRaw), now = nowMs();
  const dls = ((dlIds || []).length ? await cmd(['MGET', ...dlIds.map((i) => 'dl:' + i)]) : []).filter(Boolean).map(J).filter(Boolean);
  const pays = ((payIds || []).length ? await cmd(['MGET', ...payIds.map((i) => 'pay:p:' + i)]) : []).filter(Boolean).map(J).filter(Boolean);
  const dev = a?.deviceId ? await getDevice(a.deviceId) : null;
  const captured = pays.filter((p) => ['captured', 'partially_refunded', 'refunded'].includes(p.status)), failed = pays.filter((p) => p.status === 'failed'), latest = dls[0] || null, act = dls.find((d) => d.status === 'activated') || null, st = a ? stateOf(a, now) : { state: 'not_activated' };
  const launch = launchOf(a, s, dls, now), actAt = dev?.activatedAt || act?.activatedAt || a?.deviceAt || null, devInfo = dev || act?.device || null;
  const payStatus = captured.length ? (captured.every((p) => p.status === 'refunded') ? 'Refunded' : PCODE[captured[0].status] || 'Paid') : failed.length ? 'Failed' : s ? 'Paid' : 'No payments';
  const trialOnly = a && !a.trialSkipped && a.start && a.expiry && a.expiry > a.start;
  return {
    email, name: u?.name || '', hasAcct: !!a, ...st, plan: s?.plan || a?.plan || (trialOnly ? 'trial' : ''), flagged: !!a?.deviceId && flagged.has(a.deviceId),
    planLabel: s || (a && a.subscription === 'active') ? PLAN[s?.plan || a.plan] || 'Plan' : trialOnly ? 'Free Trial' : '—',
    access: accessOf(a, s, dls, now), launch,
    trial: trialOnly || a?.trialSkipped ? { startedAt: a.start || null, expiresAt: a.expiry || null, skippedBecausePaid: !!a.trialSkipped, daysLeft: st.state === 'trial_active' ? st.daysLeft : 0 } : null,
    subscription: s ? { plan: s.plan, kind: s.kind, status: s.status, active: hasAccess(s, now), priceVersion: s.priceVersion, amountMinor: s.amountMinor, currency: s.currency || 'INR', startedAt: s.startedAt || null, currentEnd: s.kind === 'lifetime' ? null : s.currentEnd || null, periods: s.periods || null } : null,
    payments: { status: payStatus, captured: captured.length, failed: failed.length, totalPaidMinor: captured.reduce((n, p) => n + p.amountMinor - (p.refunds || []).filter((r) => r.status !== 'failed').reduce((m, r) => m + r.amountMinor, 0), 0), last: pays[0] ? { id: pays[0].id, plan: pays[0].plan, amountMinor: pays[0].amountMinor, currency: pays[0].currency || 'INR', status: pays[0].status, at: pays[0].createdAt } : null, history: pays.slice(0, 10).map((p) => ({ id: p.id, plan: p.plan, amountMinor: p.amountMinor, currency: p.currency || 'INR', status: p.status, at: p.createdAt, refundedMinor: (p.refunds || []).filter((r) => r.status !== 'failed').reduce((n, r) => n + r.amountMinor, 0) })) },
    device: a?.deviceId ? { id: a.deviceId, short: a.deviceId.slice(0, 8), name: devInfo?.name || '', os: devInfo?.os || '', platform: platformOf(devInfo?.os) || (latest?.os ? platformOf(latest.os) || latest.os : ''), appVersion: devInfo?.appVersion || '', activatedAt: actAt, lastSeen: dev?.lastSeen || null, via: dev?.via || (act ? 'token' : ''), usage: dev?.usage ? { conversations: dev.usage.conversations || 0, messages: dev.usage.messages || 0, lastAt: dev.lastUsageAt || null } : null } : null,
    deviceAt: a?.deviceAt || null,
    download: latest ? { id: latest.id, os: latest.os, at: latest.at, status: latest.status === 'issued' && latest.exp < now ? 'expired' : latest.status, stamped: latest.stamped ?? null, slotMissing: latest.stamped === false && launch.code !== 'activated' && latest.status !== 'activated' } : null,
    downloads: dls.slice(0, 5).map((d) => ({ at: d.at, os: d.os, status: d.status === 'issued' && d.exp < now ? 'expired' : d.status, activatedAt: d.activatedAt || null, outcome: d.outcome || '', slotMissing: d.stamped === false && d.status !== 'activated' && launch.code !== 'activated' })),
    activation: actAt ? { at: actAt, outcome: act?.outcome || (a?.trialSkipped ? 'paid_activated' : 'linked') } : null,
    registeredAt: u?.at || null,
    lastSeen: Math.max(a?.deviceAt || 0, s?.updatedAt || 0, latest?.at || 0, pays[0]?.createdAt || 0, u?.at || 0),
  };
}
export async function accountEmails(limit = 400) {
  const sets = await Promise.all(['idx:accts', 'idx:subs', 'idx:dlusers', 'idx:users'].map((k) => cmd(['SMEMBERS', k]).then((x) => x || [], () => []))), set = new Set(sets.flat());
  try { const ids = (await cmd(['LRANGE', 'idx:dl', 0, 299])) || []; if (ids.length) for (const r of await cmd(['MGET', ...ids.map((i) => 'dl:' + i)])) { const d = J(r); if (d?.email) set.add(d.email); } } catch { /* older downloads from before the index existed */ }
  return [...set].slice(0, limit);
}
export async function accountRows(limit = 400) {
  const emails = await accountEmails(limit), flagged = new Set((await cmd(['SMEMBERS', 'idx:flagged'])) || []), rows = [];
  for (let i = 0; i < emails.length; i += 20) rows.push(...(await Promise.all(emails.slice(i, i + 20).map((e) => build(e, flagged)))));
  return rows.sort((x, y) => y.lastSeen - x.lastSeen);
}
export { money };
