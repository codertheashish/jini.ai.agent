#!/usr/bin/env node
// Build step: appends the 92-byte activation slot to the END of an installer, where compression and packaging cannot hide it.
//   node scripts/add-activation-slot.js dist/JINI-Setup.exe            -> writes dist/JINI-Setup.slot.exe
//   node scripts/add-activation-slot.js dist/JINI-Setup.exe out.exe    -> writes out.exe
// Safe to run twice (refuses if a slot is already there). Your original file is never modified.
const fs = require('fs'), path = require('path'), { analyse, SLOT } = require('./check-installer.js');
function addSlot(buf) {
  const a = analyse(buf); if (a.exact.length) return { error: `A slot is already present (byte ${a.exact[0]}). Nothing to do.` };
  if (a.personalised.length) return { error: 'This file is already personalised with a token. Use the original build output.' };
  return { buf: Buffer.concat([buf, SLOT]), offset: buf.length, signed: a.signed };
}
module.exports = { addSlot };
if (require.main === module) {
  const [inp, outArg] = process.argv.slice(2); if (!inp || !fs.existsSync(inp)) { console.error('Usage: node scripts/add-activation-slot.js <installer> [output]'); process.exit(2); }
  const r = addSlot(fs.readFileSync(inp)); if (r.error) { console.error(r.error); process.exit(1); }
  const out = outArg || path.join(path.dirname(inp), path.basename(inp, path.extname(inp)) + '.slot' + path.extname(inp)); fs.writeFileSync(out, r.buf);
  const v = analyse(fs.readFileSync(out)); if (!(v.ok && v.exact.length === 1 && v.exact[0] === r.offset && fs.statSync(out).size === fs.statSync(inp).size + SLOT.length)) { console.error('Verification failed.'); process.exit(1); }
  console.log(`Wrote ${out}\nThe slot is the LAST ${SLOT.length} bytes of the file (offset ${r.offset}). Verified.`);
  console.log('Next: the installer must copy those last 92 bytes to the app (see docs/DESKTOP_AUTO_ACTIVATION.md), and the app must call /api/device/auto-activate.');
  if (r.signed) console.log('Warning: the file is Authenticode-signed. The slot was added AFTER the signature; test on a clean Windows PC that it still installs and that SmartScreen/Defender accept it.');
}
