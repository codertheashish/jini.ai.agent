// TEST ONLY: a fake installer host. /JINI-Setup.exe contains the activation slot placed ACROSS a chunk boundary (the hard case for stamping);
// /plain.exe has no slot. Served in small chunks so the streaming stamp is really exercised.
const http = require('http'), crypto = require('crypto');
const SLOT = Buffer.from('@@JINI_ACTIVATION_SLOT_V1:' + '#'.repeat(64) + '@@'), OFF = 100950;
const withSlot = crypto.randomBytes(300000); SLOT.copy(withSlot, OFF); const plain = crypto.randomBytes(120000);
http.createServer((req, res) => {
  const body = req.url.startsWith('/JINI-Setup.exe') ? withSlot : req.url.startsWith('/plain.exe') ? plain : null; if (!body) { res.writeHead(404); return res.end(); }
  if (req.url.startsWith('/__raw')) return res.end();
  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': body.length });
  let i = 0; const t = setInterval(() => { if (i >= body.length) { clearInterval(t); return res.end(); } res.write(body.subarray(i, i + 1000)); i += 1000; }, 0);
}).listen(7795, '127.0.0.1', () => console.log('mock installer on 7795, slot at offset', OFF));
