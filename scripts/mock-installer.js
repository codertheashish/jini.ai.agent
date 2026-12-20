// TEST ONLY: a fake installer host. /JINI-Setup.exe contains the activation slot placed ACROSS a chunk boundary (the hard case for stamping);
// /plain.exe has no slot. Served in small chunks so the streaming stamp is really exercised.
const http = require('http'), crypto = require('crypto'), zlib = require('zlib');
const SLOT = Buffer.from('@@JINI_ACTIVATION_SLOT_V1:' + '#'.repeat(64) + '@@'), OFF = 100950;
const withSlot = crypto.randomBytes(300000); SLOT.copy(withSlot, OFF); const plain = crypto.randomBytes(120000);
// /layout.exe serves whatever /__layout?name=<x> selected, so tests can try every way an installer might (not) contain the slot.
const rnd = crypto.randomBytes(150000), W = (s) => Buffer.from(s, 'utf16le'); let layout = 'trailer';
function built(name) {
  if (name === 'trailer') return Buffer.concat([rnd, SLOT]);                                   // slot is the last 92 bytes (what scripts/add-activation-slot.js produces)
  if (name === 'start') return Buffer.concat([SLOT, rnd]);                                     // slot at byte 0
  if (name === 'utf16') { const b = Buffer.from(rnd); W(SLOT.toString()).copy(b, 5000); return b; } // wrong encoding: invisible to the server
  if (name === 'zlib') return zlib.deflateSync(Buffer.concat([rnd.subarray(0, 40000), SLOT, rnd.subarray(40000, 80000)])); // packed: invisible to the server
  if (name === 'tool') return require('./add-activation-slot.js').addSlot(rnd).buf;             // the real build step
  if (name === 'tiny') return Buffer.from('tiny file');
  if (name === 'two') { const b = Buffer.from(rnd); SLOT.copy(b, 1000); SLOT.copy(b, 90000); return b; }
  if (name === 'short') { const b = Buffer.from(rnd); Buffer.from('@@JINI_ACTIVATION_SLOT_V1:' + '#'.repeat(63) + '@@').copy(b, 2000); return b; } // 63 fill characters instead of 64
  if (name.startsWith('off:')) { const b = Buffer.from(rnd); SLOT.copy(b, Number(name.slice(4))); return b; }
  return rnd;                                                                                   // 'none'
}
http.createServer((req, res) => {
  if (req.url.startsWith('/__layout')) { layout = new URL(req.url, 'http://x').searchParams.get('name') || 'none'; res.writeHead(200); return res.end('ok'); }
  const body = req.url.startsWith('/layout.exe') ? built(layout) : req.url.startsWith('/JINI-Setup.exe') ? withSlot : req.url.startsWith('/plain.exe') ? plain : null; if (!body) { res.writeHead(404); return res.end(); }
  if (req.url.startsWith('/__raw')) return res.end();
  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': body.length });
  let i = 0; const t = setInterval(() => { if (i >= body.length) { clearInterval(t); return res.end(); } res.write(body.subarray(i, i + 997)); i += 997; }, 0);
}).listen(7795, '127.0.0.1', () => console.log('mock installer on 7795, slot at offset', OFF));
