// Minimal local stand-in for the Razorpay REST API, used ONLY by tests (the sandbox cannot reach api.razorpay.com).
// Start: node scripts/mock-razorpay.js   Then run the site with RAZORPAY_API_BASE=http://127.0.0.1:7797/v1 and RAZORPAY_MODE=test
const http = require('http');
const KEY = process.env.MOCK_RZP_KEY || 'rzp_test_mock', SECRET = process.env.MOCK_RZP_SECRET || 'secretmock';
let n = 0; const S = { orders: {}, plans: {}, subs: {}, payments: {}, refunds: [], cancels: [], calls: 0 };
const id = (p) => p + '_' + String(++n).padStart(6, '0');
http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
    const send = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); }, j = body ? JSON.parse(body) : {}, u = req.url.split('?')[0];
    if (u.startsWith('/__')) { // test helpers (no auth)
      if (u === '/__state') return send(200, S);
      if (u === '/__payment') { S.payments[j.id] = { entity: 'payment', status: 'captured', method: 'upi', currency: 'INR', ...j }; return send(200, S.payments[j.id]); }
      if (u === '/__sub') { Object.assign(S.subs[j.id], j); return send(200, S.subs[j.id]); }
      return send(404, {});
    }
    S.calls++; const auth = Buffer.from((req.headers.authorization || '').replace('Basic ', ''), 'base64').toString();
    if (auth !== KEY + ':' + SECRET) return send(401, { error: { description: 'Authentication failed' } });
    let m;
    if (req.method === 'POST' && u === '/v1/orders') { if (!(j.amount > 0)) return send(400, { error: { description: 'amount invalid' } }); const o = { id: id('order'), entity: 'order', status: 'created', ...j }; S.orders[o.id] = o; return send(200, o); }
    if (req.method === 'GET' && u === '/v1/plans') return send(200, { entity: 'collection', count: Object.keys(S.plans).length, items: Object.values(S.plans).slice(0, 1) });
    if (req.method === 'POST' && u === '/v1/plans') { const p = { id: id('plan'), entity: 'plan', ...j }; S.plans[p.id] = p; return send(200, p); }
    if (req.method === 'POST' && u === '/v1/subscriptions') { if (!S.plans[j.plan_id]) return send(400, { error: { description: 'plan not found' } }); const s = { id: id('sub'), entity: 'subscription', status: 'created', current_end: null, ...j }; S.subs[s.id] = s; return send(200, s); }
    if (req.method === 'GET' && (m = u.match(/^\/v1\/subscriptions\/(.+)$/))) return S.subs[m[1]] ? send(200, S.subs[m[1]]) : send(404, { error: { description: 'not found' } });
    if (req.method === 'POST' && (m = u.match(/^\/v1\/subscriptions\/(.+)\/cancel$/))) { const s = S.subs[m[1]]; if (!s) return send(404, { error: { description: 'not found' } }); S.cancels.push({ id: s.id, atCycleEnd: j.cancel_at_cycle_end }); if (!j.cancel_at_cycle_end) s.status = 'cancelled'; return send(200, s); }
    if (req.method === 'GET' && (m = u.match(/^\/v1\/payments\/([^/]+)$/))) return S.payments[m[1]] ? send(200, S.payments[m[1]]) : send(404, { error: { description: 'not found' } });
    if (req.method === 'POST' && (m = u.match(/^\/v1\/payments\/([^/]+)\/refund$/))) { const p = S.payments[m[1]]; if (!p) return send(404, { error: { description: 'not found' } }); const r = { id: id('rfnd'), entity: 'refund', payment_id: p.id, amount: j.amount || p.amount, status: 'processed' }; S.refunds.push(r); return send(200, r); }
    if (req.method === 'POST' && (m = u.match(/^\/v1\/payments\/([^/]+)\/capture$/))) { const p = S.payments[m[1]]; if (p) p.status = 'captured'; return send(200, p || {}); }
    return send(404, { error: { description: 'unknown route' } });
  });
}).listen(7797, '127.0.0.1', () => console.log('mock razorpay on 7797'));
