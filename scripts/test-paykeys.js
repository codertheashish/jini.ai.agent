// How the site behaves for each state of the Razorpay API keys. Run 3 times (see header of each block):
//   EXPECT_KEYS=good   keys match the mock                 EXPECT_KEYS=bad     keys are REJECTED by Razorpay (wrong secret)
//   EXPECT_KEYS=messy  keys pasted with spaces/quotes/newline but otherwise correct
const crypto = require('crypto'), H = require('./auth-helper.js');
const B = process.env.BASE || 'http://localhost:3333', S = process.env.SESSION_SECRET, MODE = process.env.EXPECT_KEYS || 'good';
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${!c && x ? '  -> ' + x : ''}`); };
const A = (() => { const v = String(Date.now() + 36e5); return 'jini_admin=' + v + '.' + crypto.createHmac('sha256', S).update(v).digest('hex'); })();
const call = (p, o = {}) => fetch(B + p, { method: o.method || 'GET', headers: { 'Content-Type': 'application/json', Origin: B, ...(o.cookie ? { Cookie: o.cookie } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined }).then(async (r) => ({ s: r.status, j: await r.json().catch(() => ({})) }));
(async () => {
  const cfg = (await call('/api/admin/plans', { cookie: A })).j.config;
  await call('/api/admin/plans', { method: 'PUT', cookie: A, body: { confirmPrice: true, plans: Object.fromEntries(['monthly', 'yearly', 'lifetime'].map((k) => { const p = cfg.plans[k]; return [k, { enabled: true, status: 'available', name: p.name, desc: p.desc, features: p.features, price: k === 'monthly' ? 30 : k === 'yearly' ? 300 : 999, priceLabel: p.priceLabel, payUrl: p.payUrl, showButton: true }]; })) } });
  await call('/api/admin/plans', { method: 'POST', cookie: A, body: { action: 'payments', on: true } });
  const cookie = await H.signin(B, { email: `keys${Date.now().toString(36)}@gmail.com` });
  console.log(`--- Razorpay keys: ${MODE}`);
  ok('logged-out customer gets a clear sign-in message (not a Razorpay error)', await (async () => { const r = await call('/api/pay/create', { method: 'POST', body: { plan: 'monthly' } }); return r.s === 401 && /sign in/i.test(r.j.error); })());
  const mo = await call('/api/pay/create', { method: 'POST', cookie, body: { plan: 'monthly' } });
  const chk = await call('/api/admin/payments', { method: 'POST', cookie: A, body: { action: 'check_connection', confirm: true } });
  const st = (await call('/api/admin/payments', { cookie: A })).j;
  if (MODE === 'bad') {
    ok('Monthly: a signed-in customer is told payments are temporarily unavailable (503)', mo.s === 503 && /temporarily unavailable/i.test(mo.j.error), JSON.stringify(mo));
    ok('the customer NEVER sees the words "Authentication failed" or any key', !/authentication failed|rzp_|secret/i.test(JSON.stringify(mo.j)));
    ok('Admin → Payments shows a red health alert naming Razorpay rejecting the keys', st.health?.code === 'RZP_AUTH' && /matching pair/.test(st.health.message), JSON.stringify(st.health));
    ok('"Check Razorpay connection" reports the real problem to the admin (400)', chk.s === 400 && /rejected the API keys/.test(chk.j.error), JSON.stringify(chk));
    ok('the admin message never contains the secret', !JSON.stringify(st).includes('secretmock') && !JSON.stringify(chk).includes('secretmock'));
    ok('the key shown to the admin is masked', /^rzp_test_…/.test(st.keys.maskedKeyId) && st.keys.maskedKeyId.length < 20);
  } else {
    ok('Monthly: a signed-in customer gets a working checkout at ₹30', mo.s === 200 && mo.j.kind === 'order' && mo.j.amount === 3000, JSON.stringify(mo));
    ok('"Check Razorpay connection" succeeds', chk.s === 200 && /accepted your API keys/.test(chk.j.message), JSON.stringify(chk));
    ok('no health alert while everything works', !st.health);
    if (MODE === 'messy') ok('stray spaces / quotes / line breaks were cleaned and reported (names only)', st.keys.cleaned.includes('RAZORPAY_KEY_SECRET') && st.keys.cleaned.includes('RAZORPAY_KEY_ID') && !JSON.stringify(st.keys).includes('secretmock'), JSON.stringify(st.keys));
    else ok('nothing needed cleaning', st.keys.cleaned.length === 0);
  }
  ok('admin check requires an admin session (401 without)', (await call('/api/admin/payments', { method: 'POST', body: { action: 'check_connection', confirm: true } })).s === 401);
  ok('a customer cannot read the admin health data (401)', (await call('/api/admin/payments', { cookie })).s === 401);
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
