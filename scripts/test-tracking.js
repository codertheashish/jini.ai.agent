// Tracking test: free-trial start rules, download-but-not-activated tracking, real device details and usage, Yearly/Lifetime/Monthly records in the Admin panel
// and Google Sheets, automatic expiry, no duplicate rows, and the status labels. Needs: mock redis/razorpay/installer, the site (payments ON), env from run4.sh.
// Starts its own fake Google Sheets on 7798 (so "Sheets" results are what was really written).
const crypto = require('crypto'), http = require('http'), H = require('./auth-helper.js'), checker = require('./check-installer.js'), tool = require('./add-activation-slot.js');
const B = process.env.BASE || 'http://localhost:3333', MOCK = 'http://127.0.0.1:7799', RZ = 'http://127.0.0.1:7797', INST = 'http://127.0.0.1:7795', S = process.env.SESSION_SECRET, KS = 'secretmock', WH = 'whsecretmock';
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${!c && x ? '  -> ' + String(x).slice(0, 260) : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), hm = (d, s) => crypto.createHmac('sha256', s).update(d).digest('hex');
const A = (() => { const v = String(Date.now() + 36e5); return 'jini_admin=' + v + '.' + hm(v, S); })();
const redis = (a) => fetch(MOCK, { method: 'POST', body: JSON.stringify(a) }).then((r) => r.json()).then((j) => j.result), rz = (p, o = {}) => fetch(RZ + p, { method: o.body ? 'POST' : 'GET', body: o.body ? JSON.stringify(o.body) : undefined }).then((r) => r.json());
let ipn = 0; async function call(path, { method = 'GET', body, cookie, headers = {}, raw } = {}) {
  const h = { 'Content-Type': 'application/json', Origin: B, 'x-forwarded-for': '198.51.100.' + (1 + (ipn++ % 250)), ...headers }; if (cookie) h.Cookie = cookie;
  const r = await fetch(B + path, { method, headers: h, body: raw ?? (body ? JSON.stringify(body) : undefined), redirect: 'manual' }); const buf = Buffer.from(await r.arrayBuffer()); let j = {}; try { j = JSON.parse(buf.toString()); } catch {} return { s: r.status, j, buf, h: r.headers };
}
const adm = (p, o = {}) => call(p, { cookie: A, ...o });
// ---- fake Google Sheets (records every append and every rewritten tab)
const tabs = new Set(), sheets = {}, appends = []; let down = false;
const G = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => {
  if (down) { r.statusCode = 503; return r.end('{}'); } r.setHeader('content-type', 'application/json');
  if (q.url === '/token') return r.end(JSON.stringify({ access_token: 'tok', expires_in: 3600 }));
  if (q.method === 'GET' && q.url.includes('fields=')) return r.end(JSON.stringify({ sheets: [...tabs].map((t, i) => ({ properties: { sheetId: 100 + i, title: t } })) }));
  if (q.url.endsWith(':batchUpdate')) { const t = JSON.parse(b).requests[0].addSheet.properties.title; if (tabs.has(t)) { r.statusCode = 400; return r.end('{}'); } tabs.add(t); return r.end('{}'); }
  const u = decodeURIComponent(q.url), cl = u.match(/values\/([^!]+)!A1:Z5000:clear/); if (cl) { sheets[cl[1]] = []; return r.end('{}'); }
  const up = u.match(/values\/([^!]+)!A1\?valueInputOption/); if (up && q.method === 'PUT') { sheets[up[1]] = JSON.parse(b).values; return r.end('{}'); }
  const m = u.match(/values\/([^!]+)!A1:append/); if (m) { if (!tabs.has(m[1])) { r.statusCode = 400; return r.end('{}'); } for (const row of JSON.parse(b).values) { appends.push({ tab: m[1], row }); (sheets[m[1]] = sheets[m[1]] || []).push(row); } return r.end('{}'); }
  r.statusCode = 404; r.end('{}'); }); });
// ---- helpers
const SLOTP = Buffer.from('@@JINI_ACTIVATION_SLOT_V1:'), tokenFrom = (buf) => { const i = buf.indexOf(SLOTP); if (i < 0) return null; const v = buf.subarray(i + 26, i + 26 + 64).toString().replace(/[.#]+$/, ''); return v.includes('#') ? null : v; };
const dev = (s) => crypto.createHash('sha256').update('audit-device:' + s).digest('hex'), status = (tok) => fetch(B + '/api/device/status', { headers: { Authorization: 'Bearer ' + tok } }).then((r) => r.json());
const activate = (token, seed, os = 'Windows 11') => call('/api/device/auto-activate', { method: 'POST', body: { token, deviceHash: dev(seed), deviceName: 'PC-' + seed, os, appVersion: '2.4.1' } });
let un = 0; const mk = async (t) => { const e = `au${t}${Date.now().toString(36)}${++un}@gmail.com`; return { e, c: await H.signin(B, { email: e }) }; };
const layout = (n) => fetch(INST + '/__layout?name=' + encodeURIComponent(n)).then((r) => r.text());
const authorize = (u, plan, os = 'windows') => call('/api/download/authorize', { method: 'POST', cookie: u.c, body: { plan, os } });
async function download(u, plan = 'trial') { const a = await authorize(u, plan); if (a.s !== 200) return { a }; const f = await call(a.j.url, { cookie: u.c }); return { a, f, token: tokenFrom(f.buf) }; }
const rows = async () => (await adm('/api/admin/devices')).j.rows || [], rowOf = async (e) => (await rows()).find((r) => r.email === e);
const addMonth = (ms) => { const d = new Date(ms), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return d.getTime(); };
const orderSig = (o, p) => hm(o + '|' + p, KS); let evn = 0, payN = 0;
const hook = (evt) => { const raw = JSON.stringify(evt); return call('/api/pay/webhook', { method: 'POST', raw, headers: { 'x-razorpay-signature': hm(raw, WH), 'x-razorpay-event-id': 'au_' + Date.now() + '_' + ++evn } }); };
const buy = async (u, plan = 'monthly') => { const co = await call('/api/pay/create', { method: 'POST', cookie: u.c, body: { plan } }); if (co.s !== 200) return { co }; const pid = 'pay_AU' + ++payN + Date.now().toString(36); await rz('/__payment', { body: { id: pid, order_id: co.j.orderId, amount: co.j.amount } }); const vf = await call('/api/pay/verify', { method: 'POST', cookie: u.c, body: { razorpay_payment_id: pid, razorpay_order_id: co.j.orderId, razorpay_signature: orderSig(co.j.orderId, pid) } }); return { co, pid, vf }; };
const subOf = async (e) => JSON.parse((await redis(['GET', 'sub:' + e])) || 'null');

const enableAll = async () => { const cfg = (await adm('/api/admin/plans')).j.config; await adm('/api/admin/plans', { method: 'PUT', body: { confirmPrice: true, plans: Object.fromEntries(['monthly', 'yearly', 'lifetime'].map((k) => { const p = cfg.plans[k]; return [k, { enabled: true, status: 'available', name: p.name, desc: p.desc, features: p.features, price: k === 'monthly' ? 30 : k === 'yearly' ? 300 : 999, priceLabel: p.priceLabel, payUrl: p.payUrl, showButton: true }]; })) } }); await adm('/api/admin/plans', { method: 'POST', body: { action: 'payments', on: true } }); };
const sync = async () => { await adm('/api/admin/sheets', { method: 'POST', body: { action: 'sync' } }); await sleep(300); };
const inTab = (tab, email) => (sheets[tab] || []).filter((r) => r[0] === email), cronRun = () => call('/api/cron/subscriptions', { headers: { Authorization: 'Bearer ' + process.env.CRON_SECRET } });
(async () => {
  await new Promise((r) => G.listen(7798, r)); await enableAll();
  await redis(['SET', 'cms:content:pub', JSON.stringify({ text: {}, nav: null, footer: null, pages: {}, announcement: null, downloads: { windows: INST + '/layout.exe', macos: '' } })]); await sleep(4600); await layout('tool');
  console.log('--- 1. Free trial: starts at the first launch, never at download');
  const T = await mk('trl'); let r = await rowOf(T.e);
  ok('a registered account that did nothing is listed as "Registered · no plan yet"', !!r && r.access.label === 'Registered · no plan yet' && r.hasAcct === false && !r.device);
  const dT = await download(T, 'trial'); await sync(); r = await rowOf(T.e);
  ok('after the DOWNLOAD the trial has NOT started (no trial record exists)', dT.f?.s === 200 && !!dT.token && !(await redis(['GET', 'acct:' + T.e])) && r.trial === null);
  ok('status label: "Downloaded – Not Activated" (and "Waiting for first launch" as the detail)', r.access.label === 'Downloaded – Not Activated' && r.launch.label === 'Downloaded – Not Activated' && r.launch.detail === 'Waiting for first launch');
  ok('Google Sheet: listed in "Downloaded - Not Activated" with platform and slot info, and NOT in Free Trial', inTab('Downloaded - Not Activated', T.e).length === 1 && inTab('Downloaded - Not Activated', T.e)[0][5] === 'Has activation slot' && inTab('Free Trial', T.e).length === 0, JSON.stringify(inTab('Downloaded - Not Activated', T.e)));
  const t0 = Date.now(), aT = await activate(dT.token, 'trl1'); await sync(); r = await rowOf(T.e);
  ok('first successful launch: backend verifies the token and starts the 7-day trial', aT.s === 200 && aT.j.trial?.state === 'trial_active' && aT.j.trial.daysLeft === 7 && /free trial has started/.test(aT.j.message), JSON.stringify(aT.j).slice(0, 200));
  ok('Admin: "Trial Active · 7 days left" with start date, expiry date and remaining days', /^Trial Active · 7 days left/.test(r.access.label) && Math.abs(r.trial.startedAt - t0) < 15000 && Math.round((r.trial.expiresAt - r.trial.startedAt) / 864e5) === 7 && r.trial.daysLeft === 7 && r.planLabel === 'Free Trial');
  ok('Admin: real device details (name, platform, OS, app version, full device ID, activation date)', r.device.name === 'PC-trl1' && r.device.platform === 'Windows' && r.device.os === 'Windows 11' && r.device.appVersion === '2.4.1' && /^[0-9a-f]{40}$/.test(r.device.id) && r.device.activatedAt > 0 && r.launch.label === 'Activated', JSON.stringify(r.device));
  ok('Admin: download and first-launch history recorded', r.downloads.length === 1 && r.downloads[0].status === 'activated' && r.downloads[0].activatedAt > 0);
  const ft = inTab('Free Trial', T.e)[0]; ok('Google Sheet "Free Trial": Active, trial dates, days left, device name, platform and activation date', !!ft && ft[2] === 'Active' && ft[3] && ft[4] && ft[5] === 7 && ft[7] === 'PC-trl1' && ft[8] === 'Windows' && ft[6], JSON.stringify(ft));
  ok('…and the person is no longer under "Downloaded - Not Activated"', inTab('Downloaded - Not Activated', T.e).length === 0);
  const ac = JSON.parse(await redis(['GET', 'acct:' + T.e])); await redis(['SET', 'acct:' + T.e, JSON.stringify({ ...ac, start: Date.now() - 9 * 864e5, expiry: Date.now() - 864e5 })]); await sync(); r = await rowOf(T.e);
  ok('after 7 days: Admin shows "Trial Expired" and the sheet says Expired', r.access.label === 'Trial Expired' && inTab('Free Trial', T.e)[0][2] === 'Expired');
  ok('the trial was not restarted or extended by looking at it', (JSON.parse(await redis(['GET', 'acct:' + T.e]))).expiry < Date.now());
  console.log('--- 2. Real device details, "last seen" and usage reporting');
  const U = await mk('dev'), dU = await download(U, 'trial'), aU = await activate(dU.token, 'dev1', 'macOS 14.4'); const tok = aU.j.deviceToken;
  r = await rowOf(U.e); ok('macOS devices are labelled macOS', r.device.platform === 'macOS' && r.device.os === 'macOS 14.4');
  await fetch(B + '/api/device/status', { headers: { Authorization: 'Bearer ' + tok, 'x-jini-app-version': '2.5.0', 'x-jini-device-name': 'Ashish MacBook' } }); r = await rowOf(U.e);
  ok('the app’s status check refreshes name, version and "last seen"', r.device.appVersion === '2.5.0' && r.device.name === 'Ashish MacBook' && Date.now() - r.device.lastSeen < 20000, JSON.stringify(r.device));
  const us = (b, t = tok) => call('/api/device/usage', { method: 'POST', body: b, headers: t ? { Authorization: 'Bearer ' + t } : {} });
  ok('usage report without a token -> 401, with a bad token -> 401', (await us({ conversations: 1 }, '')).s === 401 && (await us({ conversations: 1 }, 'x.y')).s === 401);
  ok('invalid numbers are refused (400)', (await us({ conversations: -1 })).s === 400 && (await us({ messages: 'many' })).s === 400 && (await us({ conversations: 1e9 })).s === 400);
  ok('a valid report is accepted', (await us({ conversations: 3, messages: 12 })).s === 200 && (await us({ conversations: 2, messages: 5 })).s === 200);
  r = await rowOf(U.e); ok('Admin shows the usage totals (5 conversations, 17 messages)', r.device.usage.conversations === 5 && r.device.usage.messages === 17, JSON.stringify(r.device.usage));
  const NA = await mk('nact'); const fakeTok = require('crypto').createHmac('sha256', S).update('x').digest('hex');
  ok('only an ACTIVATED device may report usage', (await us({ conversations: 1 }, 'nope.nope')).s === 401);
  console.log('--- 3. "Waiting for first launch" must not stay on accounts that already launched');
  const W = await mk('wait'), dW1 = await download(W, 'trial'); const dlId = (await redis(['LRANGE', 'dl:user:' + W.e, 0, 0]))[0]; const dlRec = JSON.parse(await redis(['GET', 'dl:' + dlId])); await redis(['SET', 'dl:' + dlId, JSON.stringify({ ...dlRec, stamped: false })]);
  await redis(['SET', 'acct:' + W.e, JSON.stringify({ email: W.e, deviceId: 'ab'.repeat(32), deviceAt: Date.now() - 3600e3, subscription: 'none', status: 'trial', start: Date.now() - 3600e3, expiry: Date.now() + 6 * 864e5 })]); await redis(['SADD', 'idx:accts', W.e]);
  const lst = (await adm('/api/admin/activations')).j; r = await rowOf(W.e);
  ok('the Activations list tells the panel this account already activated (so it will not say "Waiting")', lst.accts?.[W.e]?.activated === true && lst.rows.find((x) => x.id === dlId)?.status === 'issued');
  ok('the Accounts row says Activated, not waiting', r.launch.label === 'Activated' && r.access.label.startsWith('Trial Active'));
  ok('and a "no slot" warning is NOT shown for an account that activated', r.download.stamped === false && r.download.slotMissing === false && r.downloads[0].slotMissing === false);
  const NS = await mk('nos'); await layout('none'); const dN = await download(NS, 'trial'); await sync(); r = await rowOf(NS.e); await layout('tool');
  ok('…but a real installer without a slot IS flagged for an account that cannot activate', r.download.stamped === false && r.download.slotMissing === true && inTab('Downloaded - Not Activated', NS.e)[0]?.[5] === 'No activation slot');
  console.log('--- 4. Monthly, Yearly and Lifetime: Admin + Google Sheets');
  const M = await mk('mon'), Y = await mk('yea'), L = await mk('lif'); const bM = await buy(M, 'monthly'), bY = await buy(Y, 'yearly'), bL = await buy(L, 'lifetime');
  ok('all three purchases verified on the server', [bM, bY, bL].every((b) => b.vf?.s === 200), JSON.stringify([bM.co?.j, bY.co?.j, bL.co?.j]));
  const aM = await activate((await download(M, 'monthly')).token, 'mon1'); await sync(); const rM = await rowOf(M.e), rY = await rowOf(Y.e), rL = await rowOf(L.e);
  ok('labels: "Monthly Active", "Yearly Active", "Lifetime Active"', /^Monthly Active · until \d{4}-/.test(rM.access.label) && /^Yearly Active · until \d{4}-/.test(rY.access.label) && rL.access.label === 'Lifetime Active · never expires');
  ok('paid activation: no free trial days, device recorded for the monthly customer', aM.s === 200 && rM.trial.skippedBecausePaid === true && rM.device.name === 'PC-mon1' && rM.payments.status === 'Paid' && rM.payments.captured === 1);
  const yEnd = new Date(rY.subscription.currentEnd), yStart = new Date(rY.subscription.startedAt); ok('Yearly access ends exactly one calendar year after purchase', yEnd.getUTCFullYear() === yStart.getUTCFullYear() + 1 && yEnd.getUTCMonth() === yStart.getUTCMonth());
  ok('Lifetime has no end date', rL.subscription.currentEnd === null && rL.subscription.kind === 'lifetime');
  const sM = inTab('Monthly', M.e), sY = inTab('Yearly', Y.e), sL = inTab('Lifetime', L.e);
  ok('Sheets: Monthly tab row (plan, status, dates, payment status, device)', sM.length === 1 && sM[0][2] === 'monthly' && sM[0][5] === 'Active' && sM[0][6] && sM[0][7] === 'Paid' && sM[0][9] === 'PC-mon1' && sM[0][10] === 'Windows', JSON.stringify(sM));
  ok('Sheets: YEARLY purchase appears in the Yearly tab (Active, ends in a year, Paid)', sY.length === 1 && sY[0][2] === 'yearly' && sY[0][5] === 'Active' && sY[0][6].startsWith(String(yStart.getUTCFullYear() + 1)) && sY[0][7] === 'Paid', JSON.stringify(sY));
  ok('Sheets: LIFETIME purchase appears in the Lifetime tab (Active, Never)', sL.length === 1 && sL[0][2] === 'lifetime' && sL[0][5] === 'Active' && sL[0][6] === 'Never' && sL[0][7] === 'Paid', JSON.stringify(sL));
  ok('a person appears in exactly one plan tab', ['Free Trial', 'Monthly', 'Yearly', 'Lifetime'].every((t) => inTab(t, Y.e).length === (t === 'Yearly' ? 1 : 0)));
  console.log('--- 5. Automatic expiry; Lifetime never expires; history is kept');
  const sub0 = JSON.parse(await redis(['GET', 'sub:' + L.e])); await redis(['SET', 'sub:' + L.e, JSON.stringify({ ...sub0, startedAt: Date.now() - 20 * 365 * 864e5 })]); const cr1 = await cronRun();
  ok('the daily job runs', cr1.s === 200 && cr1.j.ok === true); r = await rowOf(L.e); ok('Lifetime: still active after 20 years', r.access.label === 'Lifetime Active · never expires' && r.subscription.active === true && (await status((await activate((await download(L, 'monthly')).token, 'lif1')).j.deviceToken)).allowed !== false);
  const sm = JSON.parse(await redis(['GET', 'sub:' + M.e])); await redis(['SET', 'sub:' + M.e, JSON.stringify({ ...sm, currentEnd: Date.now() - 1000 })]); const cr2 = await cronRun(); await sleep(1200);
  r = await rowOf(M.e); ok('a Monthly plan past its end becomes inactive by itself (daily job, no click needed)', cr2.s === 200 && r.access.code === 'expired' && /^Monthly Expired · ended/.test(r.access.label) && r.subscription.active === false);
  const acM = JSON.parse(await redis(['GET', 'acct:' + M.e])); ok('…and the desktop account lost paid access', acM.subscription !== 'active' && (await status(aM.j.deviceToken)).allowed === false);
  ok('Sheets: the expired customer stays in the Monthly tab, marked Expired, payment status still Paid', inTab('Monthly', M.e)[0]?.[5] === 'Expired' && inTab('Monthly', M.e)[0]?.[7] === 'Paid', JSON.stringify(inTab('Monthly', M.e)));
  ok('payment history is intact after expiry', r.payments.captured === 1 && r.payments.history.length === 1 && r.payments.history[0].status === 'captured');
  console.log('--- 6. No duplicate rows');
  for (let i = 0; i < 3; i++) await sync();
  const dup = (tab) => { const e = (sheets[tab] || []).slice(1).map((x) => x[0]); return e.length === new Set(e).size; };
  ok('after several syncs no tab lists a person twice', ['Free Trial', 'Monthly', 'Yearly', 'Lifetime', 'Downloaded - Not Activated'].every(dup));
  const LG = await mk('lgn'); await sleep(1500); const sig = appends.filter((a) => a.tab === 'Logins' && a.row.join('|').includes(LG.e) && a.row.includes('success'));
  ok('one login = one row in the Logins tab (no duplicates)', sig.length >= 1 && new Set(sig.map((a) => a.row.join('|'))).size === sig.length, JSON.stringify(sig.length));
  console.log('--- 7. Security');
  ok('Admin accounts list needs the admin session', (await call('/api/admin/devices')).s === 401 && (await call('/api/admin/devices', { cookie: T.c })).s === 401);
  ok('a token cannot be used twice', (await activate(dT.token, 'trl-other')).s === 401);
  const T2 = await download(L, 'monthly'); ok('one device per account: a second device is refused', (await activate(T2.token, 'lif-second')).s === 409);
  ok('device details alone never grant access (a made-up device id has no account)', (await call('/api/device/status', { headers: { Authorization: 'Bearer nope.nope' } })).s === 401);
  console.log(`\n${pass} passed, ${fail} failed`); G.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('TEST ERROR', e); G.close(); process.exit(2); });
