// Integration test for plan/pricing controls. Needs mock redis + the site with the same SESSION_SECRET. Set EXPECT_LIVE=1 when the server runs with RAZORPAY_MODE=live.
const crypto = require('crypto');
const B = process.env.BASE || 'http://localhost:3333', S = process.env.SESSION_SECRET, LIVE = process.env.EXPECT_LIVE === '1';
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };
const A = (() => { const v = String(Date.now() + 36e5); return 'jini_admin=' + v + '.' + crypto.createHmac('sha256', S).update(v).digest('hex'); })();
async function call(path, { method = 'GET', body, cookie = A, origin = B } = {}) {
  const h = { 'Content-Type': 'application/json' }; if (cookie) h.Cookie = cookie; if (origin) h.Origin = origin;
  const r = await fetch(B + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined }); let json = {}; try { json = await r.json(); } catch {} return { status: r.status, json };
}
const page = async () => (await fetch(B + '/plans')).text();
const base = (cfg) => ({ plans: Object.fromEntries(['monthly', 'yearly', 'lifetime'].map((k) => { const p = cfg.plans[k]; return [k, { enabled: p.enabled, status: p.status, name: p.name, desc: p.desc, features: p.features, price: p.amountMinor ? p.amountMinor / 100 : '', priceLabel: p.priceLabel, payUrl: p.payUrl, showButton: p.showButton }]; })) });
(async () => {
  console.log('--- 1. Authorization and safe defaults');
  ok('GET plans without admin -> 401', (await call('/api/admin/plans', { cookie: '' })).status === 401);
  ok('PUT plans without admin -> 401', (await call('/api/admin/plans', { method: 'PUT', cookie: '', body: {} })).status === 401);
  ok('payments switch without admin -> 401', (await call('/api/admin/plans', { method: 'POST', cookie: '', body: { action: 'payments', on: true } })).status === 401);
  ok('write from another origin -> 403', (await call('/api/admin/plans', { method: 'PUT', origin: 'https://evil.example', body: {} })).status === 403);
  const g = await call('/api/admin/plans'); const cfg0 = g.json.config;
  ok('all three plans default to Coming Soon', ['monthly', 'yearly', 'lifetime'].every((k) => cfg0.plans[k].status === 'coming_soon' && cfg0.plans[k].amountMinor === 0));
  ok('payments default to OFF and customers cannot pay', g.json.state.adminOn === false && g.json.state.active === false);
  const html0 = await page(); ok('public page shows 3 Coming Soon plans with original names', ['Monthly Plan', 'Yearly Plan', 'Lifetime Access'].every((n) => html0.includes(n)) && (html0.match(/Coming Soon/g) || []).length >= 3);
  console.log('--- 2. Validation');
  const b0 = base(cfg0), mut = (f) => { const b = JSON.parse(JSON.stringify(b0)); f(b); return b; };
  ok('negative price rejected', (await call('/api/admin/plans', { method: 'PUT', body: mut((b) => (b.plans.monthly.price = -5)) })).status === 400);
  ok('text price rejected', (await call('/api/admin/plans', { method: 'PUT', body: mut((b) => (b.plans.monthly.price = 'abc')) })).status === 400);
  ok('3-decimal price rejected', (await call('/api/admin/plans', { method: 'PUT', body: mut((b) => (b.plans.monthly.price = 1.234)) })).status === 400);
  ok('invalid status rejected', (await call('/api/admin/plans', { method: 'PUT', body: mut((b) => (b.plans.monthly.status = 'free')) })).status === 400);
  ok('empty name rejected', (await call('/api/admin/plans', { method: 'PUT', body: mut((b) => (b.plans.yearly.name = ' ')) })).status === 400);
  ok('javascript: payment link rejected', (await call('/api/admin/plans', { method: 'PUT', body: mut((b) => (b.plans.yearly.payUrl = 'javascript:alert(1)')) })).status === 400);
  ok('more than 12 features rejected', (await call('/api/admin/plans', { method: 'PUT', body: mut((b) => (b.plans.yearly.features = Array(13).fill('x'))) })).status === 400);
  console.log('--- 3. Pricing, versions, confirmation');
  const p1 = mut((b) => { b.plans.monthly.price = 499; b.plans.monthly.status = 'available'; b.plans.monthly.features = ['Feature <i>one</i>', 'Feature two']; b.plans.monthly.versions = [{ v: 99, amountMinor: 1 }]; });
  ok('price change without confirmation rejected', (await call('/api/admin/plans', { method: 'PUT', body: p1 })).status === 400);
  const s1 = await call('/api/admin/plans', { method: 'PUT', body: { ...p1, confirmPrice: true } }); ok('price saved with confirmation', s1.status === 200 && s1.json.config.plans.monthly.amountMinor === 49900);
  ok('server created price version 1 (client-sent versions ignored)', s1.json.config.plans.monthly.versions.length === 1 && s1.json.config.plans.monthly.versions[0].v === 1 && s1.json.config.plans.monthly.versions[0].amountMinor === 49900);
  const h1 = await page(); ok('live Plans page shows the new price and features instantly', h1.includes('₹499 / month') && h1.includes('Feature two') && h1.includes('Feature &lt;i&gt;one&lt;/i&gt;'));
  ok('saving the same price again does not add a version', (await call('/api/admin/plans', { method: 'PUT', body: p1 })).json.config.plans.monthly.versions.length === 1);
  const p2 = mut((b) => { Object.assign(b.plans.monthly, { price: 599, status: 'available' }); }); p2.plans.monthly.features = ['Feature two'];
  const s2 = await call('/api/admin/plans', { method: 'PUT', body: { ...p2, confirmPrice: true } });
  ok('second price change creates version 2 and keeps version 1', s2.json.config.plans.monthly.versions.map((v) => v.amountMinor + ':' + v.v).join() === '49900:1,59900:2' && s2.json.config.plans.monthly.priceVersion === 2);
  ok('Plans page shows ₹599', (await page()).includes('₹599 / month'));
  console.log('--- 4. ON/OFF, button visibility, lifetime');
  const p3 = JSON.parse(JSON.stringify(p2)); p3.plans.yearly.enabled = false; p3.plans.lifetime.price = 4999; p3.plans.lifetime.status = 'available'; p3.plans.monthly.showButton = false;
  await call('/api/admin/plans', { method: 'PUT', body: { ...p3, confirmPrice: true } }); const h3 = await page();
  ok('plan switched OFF disappears from the website', !h3.includes('Yearly Plan') && h3.includes('Monthly Plan') && h3.includes('Lifetime Access'));
  ok('lifetime shows a one-time price', h3.includes('₹4,999 one-time'));
  ok('Subscribe button hidden for the plan with showButton=false (only lifetime has one)', (h3.match(/>Subscribe</g) || []).length === 1);
  console.log('--- 5. Payments switch');
  const on = await call('/api/admin/plans', { method: 'POST', body: { action: 'payments', on: true, confirmText: LIVE ? undefined : undefined } });
  if (LIVE) ok('LIVE mode: enabling payments needs typed confirmation', on.status === 400); else ok('admin can switch payments ON (test mode)', on.status === 200 && on.json.state.adminOn === true);
  const st = (await call('/api/admin/plans')).json.state; ok('customers still cannot pay while PAYMENTS_ENABLED is not "true" / no keys', st.active === false && st.blockers.length >= 1);
  if (LIVE) { const on2 = await call('/api/admin/plans', { method: 'POST', body: { action: 'payments', on: true, confirmText: 'ENABLE LIVE PAYMENTS' } }); ok('LIVE mode: correct confirmation accepted', on2.status === 200); }
  ok('payments can be deactivated', (await call('/api/admin/plans', { method: 'POST', body: { action: 'payments', on: false } })).json.state.adminOn === false);
  ok('unknown action rejected', (await call('/api/admin/plans', { method: 'POST', body: { action: 'x' } })).status === 400);
  console.log('--- 6. Backup of previous config');
  const ex = await call('/api/admin/content?export=1'); ok('backup export includes the plan config', !!ex.json.plans && ex.json.plans.plans.monthly.amountMinor === 59900);
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
