// TEST ONLY: a local stand-in for the Resend email API. Stores what would have been emailed so tests can read the 6-digit code.
//   POST /emails (Bearer re_test) -> stores the message     GET /__last?to=a@b.c -> { code, subject, text }     GET /__count?to=...     POST /__fail {on:true} -> make sending fail
const http = require('http'); const box = {}; let fail = false;
http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
    const send = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); }, u = new URL(req.url, 'http://x');
    if (u.pathname === '/__fail') { fail = !!JSON.parse(b || '{}').on; return send(200, { fail }); }
    if (u.pathname === '/__last') { const m = (box[u.searchParams.get('to')] || []).slice(-1)[0]; return m ? send(200, { ...m, code: (m.text.match(/Your code: (\d{6})/) || [])[1] }) : send(404, {}); }
    if (u.pathname === '/__count') return send(200, { n: (box[u.searchParams.get('to')] || []).length });
    if (u.pathname === '/emails' && req.method === 'POST') { if ((req.headers.authorization || '') !== 'Bearer re_test') return send(401, {}); if (fail) return send(500, { message: 'down' }); const m = JSON.parse(b); for (const to of m.to) (box[to] = box[to] || []).push({ to, subject: m.subject, text: m.text, from: m.from }); return send(200, { id: 'mail_' + Date.now() }); }
    send(404, {});
  });
}).listen(7796, '127.0.0.1', () => console.log('mock mail on 7796'));
