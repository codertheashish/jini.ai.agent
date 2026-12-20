// Exhaustive test of the REAL streaming stamp (lib/activation.js stampTransform): the slot is found wherever it sits and however the download is cut into chunks,
// the file never changes size, only the slot bytes change, and a missing slot is reported honestly. No server needed.
const fs = require('fs'), crypto = require('crypto'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../lib/activation.js'), 'utf8');
const consts = src.match(/export const SLOT_PREFIX[^\n]+\n/)[0].replace('export ', '') + src.match(/const SLOT = [^\n]+\n/)[0];
const fn = src.slice(src.indexOf('export function stampTransform'), src.indexOf('export async function revoke')).replace('export ', '');
const stampTransform = new Function('TransformStream', 'Buffer', consts + fn + '; return stampTransform;')(TransformStream, Buffer);
const SLOT = Buffer.from('@@JINI_ACTIVATION_SLOT_V1:' + '#'.repeat(64) + '@@'), TOKEN = crypto.randomBytes(32).toString('base64url');
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${!c && x ? '  -> ' + x : ''}`); };
async function run(buf, chunk) {
  let found = null; const ts = stampTransform(TOKEN, (f) => { found = f; }), w = ts.writable.getWriter(), rd = ts.readable.getReader(), out = [];
  const reading = (async () => { for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(Buffer.from(value)); } })();
  for (let i = 0; i < buf.length; i += chunk) await w.write(new Uint8Array(buf.subarray(i, i + chunk))); await w.close(); await reading; return { out: Buffer.concat(out), found };
}
(async () => {
  const filler = crypto.randomBytes(1500), want = Buffer.from('@@JINI_ACTIVATION_SLOT_V1:' + TOKEN.padEnd(64, '.') + '@@');
  let bad = 0, total = 0, example = '';
  for (const pos of [0, 1, 91, 92, 93, 500, 777, 1408, 1500 - 1, 1500]) { // slot at the very start, middle, end and the trailer (pos = length)
    const file = Buffer.concat([filler.subarray(0, pos), SLOT, filler.subarray(pos)]);
    for (const chunk of [1, 2, 3, 7, 13, 64, 91, 92, 93, 100, 183, 184, 185, 512, 1000, 99999]) {
      total++; const r = await run(file, chunk), exp = Buffer.concat([filler.subarray(0, pos), want, filler.subarray(pos)]);
      if (!(r.found === true && r.out.equals(exp))) { bad++; example = example || `pos ${pos} chunk ${chunk} found=${r.found} sizeOut=${r.out.length}/${file.length}`; }
    }
  }
  ok(`slot found and token written for ${total} position x chunk-size combinations (start, middle, end, trailer; chunks of 1 byte up to whole file)`, bad === 0, example);
  const none = Buffer.concat([filler, filler]); let nb = 0; for (const chunk of [1, 5, 91, 92, 1000, 99999]) { const r = await run(none, chunk); if (!(r.found === false && r.out.equals(none))) nb++; }
  ok('no slot: the file comes out byte-for-byte identical and is reported as "no slot"', nb === 0);
  const utf = Buffer.concat([filler, Buffer.from(SLOT.toString('latin1'), 'utf16le'), filler]); const ru = await run(utf, 100); ok('slot stored as UTF-16: not found (reported honestly) and the file is untouched', ru.found === false && ru.out.equals(utf));
  const short = Buffer.concat([filler, Buffer.from('@@JINI_ACTIVATION_SLOT_V1:' + '#'.repeat(63) + '@@'), filler]); const rs = await run(short, 100); ok('slot with 63 fill characters: not found and untouched', rs.found === false && rs.out.equals(short));
  const two = Buffer.concat([SLOT, filler, SLOT]), r2 = await run(two, 50); ok('two slots: only the FIRST gets the token, the second stays untouched, size unchanged', r2.found === true && r2.out.length === two.length && r2.out.subarray(0, 92).equals(want) && r2.out.subarray(92 + 1500).equals(SLOT));
  const big = crypto.randomBytes(3 * 1024 * 1024); const rb = await run(Buffer.concat([big, SLOT]), 65536); ok('3 MB file with the slot as the trailer: found, same size, only the last 92 bytes differ', rb.found === true && rb.out.length === big.length + 92 && rb.out.subarray(0, big.length).equals(big) && rb.out.subarray(big.length).equals(want));
  const empty = await run(Buffer.alloc(0), 10); ok('empty file: no crash, reported as "no slot"', empty.found === false && empty.out.length === 0);
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('TEST ERROR', e); process.exit(2); });
