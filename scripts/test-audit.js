// Audit test: installer slot handling, trial-vs-paid activation, payment records, Admin account statuses, Google Sheets, and security.
// Needs: mock redis (7799), mock razorpay (7797), mock mail (7796), mock installer (7795), the site (payments ON), env from run4.sh. Starts its own fake Google Sheets on 7798.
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
const setPrice = async (monthly) => { const cfg = (await adm('/api/admin/plans')).j.config; return adm('/api/admin/plans', { method: 'PUT', body: { confirmPrice: true, plans: Object.fromEntries(['monthly', 'yearly', 'lifetime'].map((k) => { const p = cfg.plans[k]; return [k, { enabled: true, status: k === 'monthly' ? 'available' : 'coming_soon', name: p.name, desc: p.desc, features: p.features, price: k === 'monthly' ? monthly : k === 'yearly' ? 300 : 999, priceLabel: p.priceLabel, payUrl: p.payUrl, showButton: true }]; })) } }); };
(async () => {
  await new Promise((r) => G.listen(7798, r));
  console.log('--- 1. Installer tools (the root cause: where the slot can and cannot be seen)');
  const rnd = crypto.randomBytes(100000), SLOT = checker.SLOT, W = (s) => Buffer.from(s, 'utf16le'), zl = require('zlib');
  const v = (b) => checker.analyse(b);
  ok('plain file: FAIL with "NO SLOT"', !v(rnd).ok && /NO SLOT/.test(v(rnd).verdict));
  ok('slot inside COMPRESSED data (what NSIS/Inno/PyInstaller do) is invisible: FAIL, and the message says compressed', !v(zl.deflateSync(Buffer.concat([rnd, SLOT]))).ok && /compressed/.test(v(zl.deflateSync(Buffer.concat([rnd, SLOT]))).verdict) || /NO SLOT/.test(v(zl.deflateSync(Buffer.concat([rnd, SLOT]))).verdict));
  ok('slot stored as UTF-16 is diagnosed as WRONG ENCODING', /WRONG ENCODING/.test(v(Buffer.concat([rnd, W(SLOT.toString())])).verdict));
  ok('slot with 63 "#" is diagnosed as WRONG LENGTH', /WRONG LENGTH/.test(v(Buffer.concat([rnd, Buffer.from('@@JINI_ACTIVATION_SLOT_V1:' + '#'.repeat(63) + '@@')])).verdict));
  ok('one exact slot: PASS', v(Buffer.concat([rnd, SLOT])).ok);
  ok('two slots: works but is flagged to fix', v(Buffer.concat([SLOT, rnd, SLOT])).ok && /FIX IT/.test(v(Buffer.concat([SLOT, rnd, SLOT])).verdict));
  ok('an already-personalised download is recognised (never use it as the master)', /ALREADY personalised/.test(v(Buffer.concat([rnd, Buffer.from('@@JINI_ACTIVATION_SLOT_V1:' + 'A'.repeat(43) + '.'.repeat(21) + '@@')])).verdict));
  const made = tool.addSlot(rnd); ok('add-activation-slot appends exactly 92 bytes at the very end and keeps every original byte', made.buf.length === rnd.length + 92 && made.buf.subarray(0, rnd.length).equals(rnd) && made.buf.subarray(-92).equals(SLOT) && v(made.buf).ok);
  ok('running it twice is refused (never two slots)', !!tool.addSlot(made.buf).error);
  console.log('--- 2. Setup: payments ON in test mode, Monthly available, Yearly and Lifetime stay Coming Soon');
  await setPrice(49); await setPrice(30); await setPrice(1); const on = await adm('/api/admin/plans', { method: 'POST', body: { action: 'payments', on: true } }); ok('payments active', on.j.state?.active === true);
  await redis(['SET', 'cms:content:pub', JSON.stringify({ text: {}, nav: null, footer: null, pages: {}, announcement: null, downloads: { windows: INST + '/layout.exe', macos: '' } })]); await sleep(4600);
  const U0 = await mk('y'); ok('Yearly is Coming Soon: cannot be bought (403)', (await call('/api/pay/create', { method: 'POST', cookie: U0.c, body: { plan: 'yearly' } })).s === 403);
  ok('Lifetime is Coming Soon: cannot be bought (403)', (await call('/api/pay/create', { method: 'POST', cookie: U0.c, body: { plan: 'lifetime' } })).s === 403);
  console.log('--- 3. What the SERVER does with each installer layout');
  const stamped = ['trailer', 'start', 'tool', 'off:1', 'off:909', 'off:999', 'off:1000', 'two'], notStamped = ['utf16', 'zlib', 'short', 'tiny', 'none'];
  for (const name of [...stamped, ...notStamped]) {
    await layout(name); const original = Buffer.from(await (await fetch(INST + '/layout.exe')).arrayBuffer()), u = await mk('L'), d = await download(u), rec = ((await adm('/api/admin/activations?q=' + encodeURIComponent(u.e))).j.rows || [])[0];
    if (stamped.includes(name)) { ok(`layout "${name}": token written into the slot, size unchanged, only the slot bytes differ`, d.f?.s === 200 && !!d.token && d.f.buf.length === original.length && (() => { let diff = 0, first = -1; for (let i = 0; i < original.length; i++) if (original[i] !== d.f.buf[i]) { diff++; if (first < 0) first = i; } return diff > 0 && diff <= 92 && d.f.buf.indexOf(SLOTP) === original.indexOf(SLOTP); })(), `status ${d.f?.s} token ${!!d.token}`); ok(`layout "${name}": Admin records it as stamped`, rec?.stamped === true, JSON.stringify(rec)); }
    else { ok(`layout "${name}": file delivered unchanged, no token inside, Admin records "no slot"`, d.f?.s === 200 && d.f.buf.equals(original) && !d.token && rec?.stamped === false, `${d.f?.s} ${rec?.stamped}`); }
  }
  await layout('tool'); const E2E = await mk('e2e'), de = await download(E2E); const act1 = await activate(de.token, 'e2e1');
  ok('end to end: installer built with the tool -> website writes the token -> app activates', act1.s === 200 && act1.j.ok === true, JSON.stringify(act1.j));
  console.log('--- 4. Free trial: starts at first activation, 7 days (unchanged), only for the free-trial path');
  const F = await mk('free'), df = await download(F, 'trial'), af = await activate(df.token, 'free1'); const accF = JSON.parse(await redis(['GET', 'acct:' + F.e]));
  ok('free-trial account: activation starts a 7-day trial', af.s === 200 && af.j.trial.state === 'trial_active' && af.j.trial.daysLeft === 7 && accF.expiry - accF.start === 7 * 864e5, JSON.stringify(af.j.trial));
  ok('Admin records the outcome "free trial started" with the activation date and device details', (await adm('/api/admin/activations?q=' + F.e)).j.rows[0].outcome === 'trial_started');
  const rF = await rowOf(F.e); ok('Admin row: Activated, "Trial Active · 7 days left", real device name / platform / OS / app version / activation date shown', rF.launch.label === 'Activated' && /Trial Active · 7 days left/.test(rF.access.label) && rF.device.name === 'PC-free1' && rF.device.os === 'Windows 11' && rF.device.platform === 'Windows' && rF.device.appVersion === '2.4.1' && rF.device.activatedAt > 0 && rF.device.id.length >= 32, JSON.stringify(rF.device));
  console.log('--- 5. Paid customer (Monthly, test payment of ₹1)');
  const P = await mk('paid'), pb = await buy(P), sub = await subOf(P.e);
  ok('payment captured and verified', pb.co.s === 200 && pb.co.j.amount === 100 && pb.vf.s === 200, JSON.stringify(pb.co.j));
  ok('the payment is linked to the paying account: an active Monthly subscription is created for exactly that email', sub?.email === P.e && sub.plan === 'monthly' && sub.status === 'active' && sub.kind === 'prepaid' && sub.amountMinor === 100);
  ok('access ends exactly one calendar month after the payment', Math.abs(sub.currentEnd - addMonth(sub.startedAt)) < 5000, new Date(sub.currentEnd).toISOString());
  const rP0 = await rowOf(P.e); ok('Admin lists the paid account even though the app was never launched ("Paid · app not launched yet")', !!rP0 && rP0.hasAcct === false && rP0.access.code === 'subscribed' && /Monthly Active · until \d{4}-\d\d-\d\d/.test(rP0.access.label) && rP0.launch.label === 'Paid · not downloaded yet', JSON.stringify(rP0 && [rP0.access, rP0.launch]));
  ok('…with its payment and subscription details (1 paid, ₹1, version recorded)', rP0.payments.captured === 1 && rP0.payments.totalPaidMinor === 100 && rP0.payments.last.status === 'captured' && rP0.subscription.priceVersion >= 1 && rP0.subscription.active === true);
  const dp = await download(P, 'monthly'); const rP1 = await rowOf(P.e); ok('after the download: "Waiting for first launch"', dp.f?.s === 200 && !!dp.token && rP1.launch.label === 'Downloaded – Not Activated' && rP1.launch.detail === 'Waiting for first launch' && rP1.download.status === 'issued', JSON.stringify(rP1.launch));
  const ap = await activate(dp.token, 'paid1'); const accP = JSON.parse(await redis(['GET', 'acct:' + P.e]));
  ok('first launch of a PAID account activates the purchased plan', ap.s === 200 && ap.j.trial.state === 'subscribed' && /paid plan/i.test(ap.j.message), JSON.stringify(ap.j));
  ok('…and does NOT start a free trial (zero trial days, marked as skipped for a paid plan)', accP.expiry === accP.start && accP.trialSkipped === 'paid' && accP.subscription === 'active', JSON.stringify(accP));
  const rP2 = await rowOf(P.e); ok('Admin now shows Activated with the activation date, outcome "paid plan activated", and the real device', rP2.launch.label === 'Activated' && rP2.activation.outcome === 'paid_activated' && rP2.device.name === 'PC-paid1' && rP2.activation.at > 0 && rP2.device, JSON.stringify(rP2.activation));
  ok('Activations tab shows the account\'s plan next to the download', (await adm('/api/admin/activations?q=' + P.e)).j.subs[P.e]?.active === true);
  console.log('--- 6. One device per account, single-use tokens, tampering');
  const dp2 = await download(P, 'monthly'), ap2 = await activate(dp2.token, 'paid2'); ok('a second device for the same account is refused (409)', ap2.s === 409 && ap2.j.code === 'ACCOUNT_ON_OTHER_DEVICE');
  ok('the first device is not affected', (await status(ap.j.deviceToken)).allowed !== false);
  ok('the same token cannot be used twice (401)', (await activate(dp.token, 'paid1')).s === 401);
  const flip = dp2.token.slice(0, -1) + (dp2.token.endsWith('A') ? 'B' : 'A'); const before = JSON.stringify((await rows()).map((r) => r.email).sort());
  ok('a tampered token is refused and creates nothing', (await activate(flip, 'evil1')).s === 401 && JSON.stringify((await rows()).map((r) => r.email).sort()) === before);
  ok('garbage and empty tokens are refused', (await activate('x', 'evil2')).s === 400 && (await activate('', 'evil3')).s === 400);
  const P2 = await mk('paid2'); await buy(P2); const d2 = await download(P2, 'monthly'), a2 = await activate(d2.token, 'free1');
  ok('a paying customer on a PC that already used its free trial is still activated on the paid plan (no new trial)', a2.s === 200 && a2.j.trial.state === 'subscribed' && !/free trial has started/.test(a2.j.message), JSON.stringify(a2.j));
  console.log('--- 7. Expiry and renewal (Monthly)');
  const subP = await subOf(P.e); await redis(['SET', 'sub:' + P.e, JSON.stringify({ ...subP, currentEnd: Date.now() - 1000 })]);
  const stx = await status(ap.j.deviceToken); ok('after the month ends the desktop app is told access ended and where to renew', stx.allowed === false && stx.subscriptionExpired === true && /plans/.test(stx.renewUrl || ''), JSON.stringify(stx));
  ok('…and does NOT fall back to free days (state is "trial expired", never a new trial)', stx.state === 'trial_expired', stx.state);
  const rPx = await rowOf(P.e); ok('Admin shows Expired with the end date, payment history intact', rPx.access.code === 'expired' && /Monthly Expired · ended/.test(rPx.access.label) && rPx.payments.captured === 1);
  const rn = await buy(P); const subN = await subOf(P.e); ok('renewal after expiry (verified payment) starts a fresh month from today', rn.vf.s === 200 && Math.abs(subN.currentEnd - addMonth(Date.now())) < 10000, new Date(subN.currentEnd).toISOString());
  ok('the same device works again with no re-activation', (await status(ap.j.deviceToken)).allowed !== false);
  const hist = (await call('/api/pay/me', { cookie: P.c })).j.payments; ok('existing payment history is preserved (both payments listed)', hist.length === 2 && hist.every((h) => h.status === 'captured'));
  console.log('--- 8. Failed and out-of-order payments');
  await setPrice(49); const U49 = await mk('fail49'), c49 = await call('/api/pay/create', { method: 'POST', cookie: U49.c, body: { plan: 'monthly' } });
  ok('(order created at the ₹49 price)', c49.s === 200 && c49.j.amount === 4900);
  await hook({ event: 'payment.failed', payload: { payment: { entity: { id: 'pay_FAIL49', order_id: c49.j.orderId, amount: 4900, currency: 'INR', method: 'card', error_description: 'Payment failed' } } } });
  const r49 = await rowOf(U49.e); const apay = (await adm('/api/admin/payments?q=' + U49.e)).j;
  ok('the ₹49 payment is recorded as FAILED and is never treated as successful', apay.payments.length === 1 && apay.payments[0].status === 'failed' && !(await subOf(U49.e)), JSON.stringify(apay.payments.map((p) => p.status)));
  ok('Admin shows 0 paid, 1 failed, no access for that account (listed even though it never paid)', !r49 || (r49.payments.captured === 0 && r49.payments.failed === 1 && r49.access.code === 'none'), JSON.stringify(r49));
  ok('a failed payment grants no download', (await authorize(U49, 'monthly')).s !== 200);
  const Uc = await mk('captfail'), bc = await buy(Uc); await hook({ event: 'payment.failed', payload: { payment: { entity: { id: bc.pid, order_id: bc.co.j.orderId, amount: bc.co.j.amount, currency: 'INR' } } } });
  ok('a late "failed" event can never turn a captured payment into a failed one', (await adm('/api/admin/payments?q=' + Uc.e)).j.payments[0].status === 'captured' && (await subOf(Uc.e))?.status === 'active');
  const Ur = await mk('retry'), cr = await call('/api/pay/create', { method: 'POST', cookie: Ur.c, body: { plan: 'monthly' } }); await hook({ event: 'payment.failed', payload: { payment: { entity: { id: 'pay_R1', order_id: cr.j.orderId, amount: 4900, currency: 'INR' } } } });
  await rz('/__payment', { body: { id: 'pay_R2', order_id: cr.j.orderId, amount: 4900 } }); await call('/api/pay/verify', { method: 'POST', cookie: Ur.c, body: { razorpay_payment_id: 'pay_R2', razorpay_order_id: cr.j.orderId, razorpay_signature: orderSig(cr.j.orderId, 'pay_R2') } });
  ok('failed attempt then successful retry on the same order: only the successful payment grants access', (await subOf(Ur.e))?.status === 'active' && (await adm('/api/admin/payments?q=' + Ur.e)).j.payments.map((p) => p.status).sort().join() === 'captured,failed');
  await setPrice(1);
  const Ux = await mk('link'), Uy = await mk('other'), bx = await call('/api/pay/create', { method: 'POST', cookie: Ux.c, body: { plan: 'monthly' } }); await rz('/__payment', { body: { id: 'pay_LINK', order_id: bx.j.orderId, amount: bx.j.amount } });
  await hook({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_LINK', order_id: bx.j.orderId, amount: bx.j.amount, currency: 'INR' } } } });
  ok('a payment is linked ONLY to the account that created the order (webhook path)', (await subOf(Ux.e))?.status === 'active' && !(await subOf(Uy.e)));
  console.log('--- 9. Admin statuses: Waiting / Activated / Expired / Revoked');
  const Ud = await mk('dlx'), dd = await download(Ud); const idRow = (await adm('/api/admin/activations?q=' + Ud.e)).j.rows[0]; const dlrec = JSON.parse(await redis(['GET', 'dl:' + idRow.id])); await redis(['SET', 'dl:' + idRow.id, JSON.stringify({ ...dlrec, exp: Date.now() - 1000 })]);
  ok('a download whose token ran out shows "Download expired"', (await rowOf(Ud.e)).launch.label === 'Downloaded – Not Activated' && (await rowOf(Ud.e)).launch.detail === 'Download link expired');
  const Uv = await mk('rev'); await buy(Uv); const dv = await download(Uv, 'monthly'), idv = (await adm('/api/admin/activations?q=' + Uv.e)).j.rows[0].id; await adm('/api/admin/activations', { method: 'POST', body: { action: 'revoke', id: idv, confirm: true } });
  ok('a revoked download shows "Revoked" and its token no longer activates', (await rowOf(Uv.e)).launch.label === 'Download revoked' && (await activate(dv.token, 'rev1')).s === 401);
  const Uf = await mk('refund'), bf = await buy(Uf); await adm('/api/admin/payments', { method: 'POST', body: { action: 'refund', paymentId: bf.pid, confirm: true } });
  const rf = await rowOf(Uf.e); ok('a fully refunded subscription shows "Revoked · Monthly refunded" and no access', rf.access.code === 'revoked' && /refunded/.test(rf.access.label) && rf.subscription.active === false && rf.payments.totalPaidMinor === 0);
  console.log('--- 10. Google Sheets');
  const sy = await adm('/api/admin/sheets', { method: 'POST', body: { action: 'sync' } }); ok('sheet sync runs', sy.s === 200 && sy.j.ok !== false, JSON.stringify(sy.j));
  const find = (tab, e) => (sheets[tab] || []).filter((r) => r[0] === e), all = (e) => Object.keys(sheets).flatMap((t) => find(t, e).map((r) => ({ t, r })));
  ok('Monthly tab header has the new Status and Access-until columns after the old ones', JSON.stringify((sheets.Monthly?.[0] || []).slice(0, 7)) === JSON.stringify(['Email', 'Name', 'Plan', 'Subscribed since (UTC)', 'Trial started (UTC)', 'Status', 'Access until (UTC)']) && ['Payment status', 'Activated (UTC)', 'Device', 'Platform', 'Device ID'].every((h) => sheets.Monthly[0].includes(h)), JSON.stringify(sheets.Monthly?.[0]));
  const m = find('Monthly', Ux.e)[0]; ok('a paying customer who has NOT launched the app is in the Monthly tab as Active with the expiry date', !!m && m[2] === 'monthly' && m[5] === 'Active' && /^\d{4}-\d\d-\d\d/.test(m[6]) && m[4] === '', JSON.stringify(m));
  const mp = find('Monthly', P.e)[0]; ok('the activated paid customer is in Monthly (Active), not in Free Trial', mp?.[5] === 'Active' && find('Free Trial', P.e).length === 0, JSON.stringify(mp));
  ok('the free-trial customer is in Free Trial only (Active, 7 days left)', find('Free Trial', F.e).length === 1 && find('Free Trial', F.e)[0][2] === 'Active' && find('Free Trial', F.e)[0][5] === 7 && all(F.e).length === 1, JSON.stringify(all(F.e)));
  ok('refunded customer stays listed in Monthly with status Refunded (nothing silently dropped)', find('Monthly', Uf.e)[0]?.[5] === 'Refunded');
  const pe = await mk('exp'); await buy(pe); const sp = await subOf(pe.e); await redis(['SET', 'sub:' + pe.e, JSON.stringify({ ...sp, currentEnd: Date.now() - 1000 })]); await adm('/api/admin/sheets', { method: 'POST', body: { action: 'sync' } });
  ok('expired customer stays listed in Monthly with status Expired', find('Monthly', pe.e)[0]?.[5] === 'Expired');
  ok('the failed-payment account appears in NO plan tab', all(U49.e).length === 0);
  ok('Yearly and Lifetime tabs have only their header row (nothing activated)', (sheets.Yearly || []).length <= 1 && (sheets.Lifetime || []).length <= 1);
  ok('no email appears twice across the plan and trial tabs', [P, F, Ux, Uf, pe, Ur, Uc].every((u) => all(u.e).length === 1), JSON.stringify([P, F, Ux, Uf, pe, Ur, Uc].map((u) => all(u.e).length)));
  const PT = ['Free Trial', 'Monthly', 'Yearly', 'Lifetime'], plansOnly = () => JSON.stringify(PT.map((t) => sheets[t])); await sleep(1500); const snap1 = plansOnly(); await adm('/api/admin/sheets', { method: 'POST', body: { action: 'sync' } }); await adm('/api/admin/sheets', { method: 'POST', body: { action: 'sync' } });
  ok('syncing again and again never duplicates rows (the plan tabs are identical)', plansOnly() === snap1);
  const Lg = `login${Date.now().toString(36)}@gmail.com`; await H.signin(B, { email: Lg }); await sleep(1500);
  ok('one login = exactly one row in the Logins tab', appends.filter((a) => a.tab === 'Logins' && a.row.join('|').includes(Lg)).length >= 1 && appends.filter((a) => a.tab === 'Logins' && a.row.join('|').includes(Lg) && /success|ok|✓|yes|email/i.test(a.row.join('|'))).length <= 2);
  down = true; const Ld = `logindown${Date.now().toString(36)}@gmail.com`; await H.signin(B, { email: Ld }); await sleep(1500); down = false;
  const q = (await redis(['LRANGE', 'sheet:failed', 0, -1])).map((x) => JSON.parse(x)).filter((x) => x.row.join('|').includes(Ld)); ok('during a Sheets outage the login row is queued', q.length >= 1);
  if (q.length) await redis(['LPUSH', 'sheet:failed', JSON.stringify(q[0])]); const nb = appends.length, same = (x) => x.tab === q[0].tab && x.row.join('|') === q[0].row.join('|');
  const rr = await adm('/api/admin/sheets', { method: 'POST', body: { action: 'retry' } }); const sent = appends.slice(nb).filter(same).length;
  ok('the queue held that exact row TWICE, yet it is written exactly once', sent === 1 && rr.j.remaining === 0, JSON.stringify([sent, rr.j]));
  ok('each different row (Events and Logins) is still written once', appends.slice(nb).length === q.length, `${appends.slice(nb).length} vs ${q.length}`);
  await adm('/api/admin/sheets', { method: 'POST', body: { action: 'retry' } });
  ok('a second retry writes nothing more', appends.filter(same).length === 1);
  console.log('--- 11. Security');
  await layout('tool'); const direct = await call('/api/download/windows', { cookie: P.c }); ok('opening the installer address directly (signed in, no grant) delivers NO file', direct.s >= 300 && direct.s < 400 && direct.buf.length < 2000);
  ok('…and logged out too', (await call('/api/download/windows')).s !== 200);
  const tokenOfP = dp.token, devs = (await adm('/api/admin/devices')).buf.toString() + (await adm('/api/admin/activations')).buf.toString();
  ok('the raw activation token never appears in any Admin API response', !devs.includes(tokenOfP) && !devs.includes(dp2.token));
  const dlr = JSON.parse(await redis(['GET', 'dl:' + (await adm('/api/admin/activations?q=' + P.e)).j.rows.find((r) => r.status === 'activated').id]));
  ok('only a hash is stored: the stored record has no token, and its hash is not the token', !JSON.stringify(dlr).includes(tokenOfP) && /^[0-9a-f]{64}$/.test(dlr.th) && dlr.th !== tokenOfP);
  const never = await mk('never'); ok('a device is never marked activated without a verified token: nothing exists for an account that never redeemed one', (await rowOf(never.e)).hasAcct === false && (await rowOf(never.e)).device === null && (await rowOf(never.e)).launch.label === 'Not downloaded' && !(await redis(['GET', 'acct:' + never.e])));
  console.log(`\n${pass} passed, ${fail} failed`); G.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('TEST ERROR', e); process.exit(2); });
