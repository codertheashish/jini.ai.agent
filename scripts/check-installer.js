#!/usr/bin/env node
// Tells you whether an installer can be personalised by the JINI website, and if not, exactly why.
//   node scripts/check-installer.js path/to/JINI-Setup.exe [--json]
// Exit code 0 = the server can write an activation token into it, 1 = it cannot.
const fs = require('fs');
const PREFIX = '@@JINI_ACTIVATION_SLOT_V1:', FILL = 64, SUFFIX = '@@', SLOT = Buffer.from(PREFIX + '#'.repeat(FILL) + SUFFIX);
const wide = (s) => Buffer.from(s, 'utf16le');
function allOffsets(buf, needle, max = 50) { const out = []; let i = -1; while ((i = buf.indexOf(needle, i + 1)) >= 0 && out.length < max) out.push(i); return out; }
function pe(buf) { // minimal PE reader: signature table, end of the last section (start of any appended "overlay")
  if (buf.length < 64 || buf.readUInt16LE(0) !== 0x5a4d) return null; const lf = buf.readUInt32LE(0x3c); if (lf + 24 > buf.length || buf.readUInt32LE(lf) !== 0x4550) return null;
  const nSec = buf.readUInt16LE(lf + 6), optSize = buf.readUInt16LE(lf + 20), opt = lf + 24, magic = buf.readUInt16LE(opt), ddOff = opt + (magic === 0x20b ? 112 : 96);
  const cert = ddOff + 4 * 8 + 8 <= buf.length ? { offset: buf.readUInt32LE(ddOff + 32), size: buf.readUInt32LE(ddOff + 36) } : { offset: 0, size: 0 };
  let end = 0; for (let i = 0; i < nSec; i++) { const s = opt + optSize + i * 40; if (s + 40 > buf.length) break; end = Math.max(end, buf.readUInt32LE(s + 20) + buf.readUInt32LE(s + 16)); }
  return { signed: cert.size > 0, certOffset: cert.offset, certSize: cert.size, sectionsEnd: end, bits: magic === 0x20b ? 64 : 32 };
}
function kind(buf) {
  const has = (s) => buf.indexOf(Buffer.from(s, 'latin1')) >= 0, k = [];
  if (has('NullsoftInst')) k.push('NSIS installer (its contents are compressed)'); if (has('Inno Setup Setup Data')) k.push('Inno Setup installer (its contents are compressed)');
  if (has('MEI\x0c\x0b\x0a\x0b\x0e') || has('pyi-runtime-tmpdir') || has('PyInstaller')) k.push('PyInstaller one-file EXE (Python code inside is compressed)');
  if (has('Electron') && has('app.asar')) k.push('Electron app'); if (buf.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]))) k.push('MSI package'); if (buf.indexOf(Buffer.from([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) >= 0) k.push('contains 7-Zip data (compressed)');
  if (buf.length > 512 && buf.subarray(buf.length - 512, buf.length - 508).toString('latin1') === 'koly') k.push('macOS disk image (DMG): compressed unless built as UDRO/UDRW');
  return k;
}
function analyse(buf) {
  const exact = allOffsets(buf, SLOT), prefixA = allOffsets(buf, Buffer.from(PREFIX)), prefixW = allOffsets(buf, wide(PREFIX)), slotW = allOffsets(buf, wide(PREFIX + '#'.repeat(FILL) + SUFFIX)), loose = [...allOffsets(buf, Buffer.from('JINI_ACTIVATION')), ...allOffsets(buf, wide('JINI_ACTIVATION'))];
  const personalised = prefixA.filter((o) => !exact.includes(o) && buf.subarray(o + PREFIX.length + FILL, o + PREFIX.length + FILL + 2).toString() === SUFFIX);
  const p = pe(buf), r = { size: buf.length, type: p ? `Windows PE (${p.bits}-bit)` : 'not a Windows PE file', packaging: kind(buf), signed: p ? p.signed : null, exact, personalised, wideCopies: [...new Set([...prefixW, ...slotW])], looseMatches: [...new Set(loose)].slice(0, 5), pe: p };
  const where = (o) => (p && p.signed && o >= p.certOffset ? 'after the signature (trailer)' : p && o >= p.sectionsEnd ? 'in the appended trailer' : `at ${(100 * o / buf.length).toFixed(1)}% of the file`);
  if (exact.length === 1) { r.ok = true; r.verdict = `OK. One unpersonalised slot at byte ${exact[0]} (${where(exact[0])}). The website can write the token into this installer.`; }
  else if (exact.length > 1) { r.ok = true; r.verdict = `WORKS, BUT FIX IT: ${exact.length} slots found. The website fills only the first, and the app may read a different one. Keep exactly one.`; }
  else if (personalised.length) { r.ok = false; r.verdict = `This file is ALREADY personalised (a token is written into it at byte ${personalised[0]}). It was downloaded from the website. Never upload a downloaded copy as the master installer.`; }
  else if (r.wideCopies.length) { r.ok = false; r.verdict = `WRONG ENCODING. The slot is stored as UTF-16 (wide characters) at byte ${r.wideCopies[0]}. The website searches for the plain 92-byte ASCII text, so it never finds it. Store it as an ANSI/ASCII byte string.`; }
  else if (prefixA.length) { r.ok = false; r.verdict = `WRONG LENGTH/FORMAT. The slot prefix is present at byte ${prefixA[0]} but it is not exactly 64 "#" characters followed by "@@" (found: ${JSON.stringify(buf.subarray(prefixA[0], prefixA[0] + 100).toString('latin1'))}).`; }
  else if (r.looseMatches.length) { r.ok = false; r.verdict = `NO EXACT SLOT. Something similar exists (e.g. at byte ${r.looseMatches[0]}) but it is not the exact required string.`; }
  else { r.ok = false; r.verdict = 'NO SLOT in the file bytes. ' + (r.packaging.length ? `This looks like: ${r.packaging.join('; ')}. A string inside compressed data cannot be seen by the website, which is the usual reason a slot "disappears".` : 'The string was never added to this build, or it was compressed away.') + ' Fix: run  node scripts/add-activation-slot.js <installer>  as the last build step and have the installer pass the value to the app (see docs/DESKTOP_AUTO_ACTIVATION.md).'; }
  return r;
}
module.exports = { analyse, SLOT };
if (require.main === module) {
  const f = process.argv[2], json = process.argv.includes('--json'); if (!f || !fs.existsSync(f)) { console.error('Usage: node scripts/check-installer.js <installer-file> [--json]'); process.exit(2); }
  const r = analyse(fs.readFileSync(f));
  if (json) console.log(JSON.stringify(r, null, 2)); else {
    console.log(`File:      ${f}\nSize:      ${r.size.toLocaleString()} bytes\nType:      ${r.type}${r.packaging.length ? '\nPackaging: ' + r.packaging.join('; ') : ''}${r.signed !== null ? '\nSigned:    ' + (r.signed ? 'yes (Authenticode)' : 'no') : ''}\n\n${r.ok ? 'RESULT: PASS' : 'RESULT: FAIL'}\n${r.verdict}`);
    if (r.ok && r.signed) console.log('\nNote: the file is signed. The website changes bytes inside the file, which breaks an Authenticode signature unless the slot is in the trailer AFTER the signature. See docs/DESKTOP_AUTO_ACTIVATION.md.');
  }
  process.exit(r.ok ? 0 : 1);
}
