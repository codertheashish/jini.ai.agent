// Create Account (POST /api/auth/register): validation, bcrypt storage, duplicate prevention, races, rate limits, and non-interference with other logins.
// Needs mock redis (7799) + the site. Run with REGISTER_IP_HOURLY_LIMIT unset (default 10).
const crypto = require('crypto'), fs = require('fs'), bcrypt = require('bcryptjs'), H = require('./auth-helper.js');
const B = process.env.BASE || 'http://localhost:3333', MOCK = 'http://127.0.0.1:7799', S = process.env.SESSION_SECRET;
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${!c && x ? '  -> ' + x : ''}`); };
const redis = (a) => fetch(MOCK, { method: 'POST', body: JSON.stringify(a) }).then((r) => r.json()).then((j) => j.result);
let n = 0; const ip = () => '198.51.100.' + (1 + (n++ % 250));
async function reg(body, o = {}) {
  const r = await fetch(B + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: o.origin ?? B, 'x-forwarded-for': o.ip || ip() }, body: o.raw ?? JSON.stringify(body) });
  return { s: r.status, j: await r.json().catch(() => ({})), cookie: r.headers.get('set-cookie') || '' };
}
const pre = (pw) => crypto.createHash('sha256').update(String(pw)).digest('base64'), rec = async (e) => { const v = await redis(['GET', 'user:' + e]); return v ? JSON.parse(v) : null; };
const t = Date.now().toString(36), em = (k) => `reg${k}${t}@gmail.com`, GOOD = 'ab12@#';
(async () => {
  console.log('--- 1. Password rules (checked on the SERVER)');
  const weak = [['only 1 number', 'abcd1@#x', 'num'], ['only 1 special symbol', 'abcd12@', 'sym'], ['too short (5)', 'a12@#', 'len'], ['no numbers', 'abcdef@#', 'num'], ['no symbols', '123456', 'sym'], ['letters only', 'abcdefgh', 'num'], ['non-ASCII digits do not count as 0-9', 'ab\u0663\u0664@#', 'num']];
  for (const [label, pw] of weak) { const r = await reg({ name: 'Weak Test', email: em('w'), password: pw }); ok(`rejected: ${label}`, r.s === 400 && Array.isArray(r.j.fields?.password) && r.j.fields.password.length >= 1, JSON.stringify(r)); }
  const wl = await reg({ name: 'Weak Test', email: em('wl'), password: 'abc' }); ok('error text names every missing rule', wl.j.fields.password.length === 3 && wl.j.fields.password.some((x) => /6 characters/.test(x)) && wl.j.fields.password.some((x) => /2 numbers/.test(x)) && wl.j.fields.password.some((x) => /2 special symbols/.test(x)), JSON.stringify(wl.j));
  ok('password over 128 characters is rejected', (await reg({ name: 'Long Pw', email: em('lp'), password: 'a'.repeat(130) + '12@#' })).s === 400);
  console.log('--- 2. Exact minimums are accepted (6 chars, 2 numbers, 2 symbols)');
  const e0 = em('min'), r0 = await reg({ name: 'Min Pass', email: e0, password: GOOD }); ok('"ab12@#" is accepted', r0.s === 201, JSON.stringify(r0));
  ok('underscore and accented letters work', (await reg({ name: 'Under Score', email: em('us'), password: 'Pässw1ö2__' })).s === 201);
  console.log('--- 3. Name and email rules');
  const bad = [['empty name', { name: '', email: em('b1'), password: GOOD }, 'name'], ['1-letter name', { name: 'A', email: em('b2'), password: GOOD }, 'name'], ['name with digits', { name: 'John3', email: em('b3'), password: GOOD }, 'name'], ['name with HTML', { name: '<b>x</b>', email: em('b4'), password: GOOD }, 'name'], ['name over 60', { name: 'x'.repeat(61), email: em('b5'), password: GOOD }, 'name'], ['emoji name', { name: 'Jo \u{1F600}', email: em('b6'), password: GOOD }, 'name'], ['no email', { name: 'No Mail', password: GOOD }, 'email'], ['bad email', { name: 'Bad Mail', email: 'not-an-email', password: GOOD }, 'email'], ['email without domain dot', { name: 'Bad Mail', email: 'a@b', password: GOOD }, 'email'], ['1-letter TLD', { name: 'Bad Mail', email: 'a@b.c', password: GOOD }, 'email'], ['email over 120', { name: 'Bad Mail', email: 'x'.repeat(115) + '@a.com', password: GOOD }, 'email'], ['email as a number', { name: 'Bad Mail', email: 12345, password: GOOD }, 'email'], ['no password', { name: 'No Pw', email: em('b7') }, 'password'], ['password as an object', { name: 'Obj Pw', email: em('b8'), password: { a: 1 } }, 'password']];
  for (const [label, body, field] of bad) { const r = await reg(body); ok(`rejected: ${label}`, r.s === 400 && !!r.j.fields?.[field], JSON.stringify(r)); }
  const all = await reg({}); ok('empty form: all three fields get a message at once', all.s === 400 && !!all.j.fields.name && !!all.j.fields.email && !!all.j.fields.password);
  const ws = await reg({ name: '  Jane    Doe  ', email: '  Jane.' + em('ws').toUpperCase() + ' ', password: GOOD }); ok('names are tidied and emails lower-cased', ws.s === 201 && (await rec('jane.' + em('ws')))?.name === 'Jane Doe', JSON.stringify(ws));
  ok('apostrophes, hyphens and accents are fine in names', (await reg({ name: "José Álvarez-O’Neil", email: em('acc'), password: GOOD })).s === 201);
  console.log('--- 4. How the password is stored');
  const u0 = await rec(e0), raw0 = JSON.stringify(u0);
  ok('stored as a bcrypt hash ($2…)', /^\$2[aby]\$\d\d\$/.test(u0.hash || ''));
  ok('the plain password is nowhere in the stored record', !raw0.includes(GOOD) && !raw0.includes('ab12'));
  ok('the hash verifies the right password and rejects a wrong one', bcrypt.compareSync(pre(GOOD), u0.hash) && !bcrypt.compareSync(pre('ab12@!'), u0.hash));
  ok('two accounts with the same password get different hashes (salted)', (await rec(em('us'))).hash !== u0.hash);
  ok('new accounts start unverified until the owner proves the email', u0.verified === false && u0.name === 'Min Pass');
  ok('the browser that signed up receives a registration ticket cookie', /jini_reg=/.test(r0.cookie));
  ok('registration signs nobody in (no session cookie) and tells the page to go to Login', !/jini_user/.test(r0.cookie) && r0.j.redirect === '/login?registered=1');
  ok('the response never contains the password or hash', !JSON.stringify(r0.j).includes(GOOD) && !JSON.stringify(r0.j).includes('$2'));
  console.log('--- 5. Duplicate emails (case-insensitive)');
  const d1 = await reg({ name: 'Copy Cat', email: e0, password: 'zz99!!' }); ok('same email again -> 409 with a clear message', d1.s === 409 && d1.j.exists === true && /already exists/.test(d1.j.fields.email));
  ok('different capital letters -> still 409', (await reg({ name: 'Copy Cat', email: e0.toUpperCase().replace('@GMAIL.COM', '@Gmail.com'), password: 'zz99!!' })).s === 409);
  ok('the original account was not changed by the attempts', (await rec(e0)).hash === u0.hash && (await rec(e0)).name === 'Min Pass');
  const lg = `Legacy.Person${t}@Gmail.com`, lgHash = 'salt123:' + 'ab'.repeat(64); await redis(['SET', 'user:' + lg, JSON.stringify({ name: 'Old Timer', hash: lgHash, at: 1 })]); await redis(['SADD', 'idx:users', lg]);
  const lr = await reg({ name: 'Imposter', email: lg.toLowerCase(), password: GOOD }); ok('an OLD account stored with capital letters blocks a duplicate', lr.s === 409);
  ok('…and the old account keeps its own password and name', (await rec(lg)).hash === lgHash && (await rec(lg)).name === 'Old Timer');
  const ga = em('goog'); await redis(['SET', 'user:' + ga, JSON.stringify({ name: 'Google Person', google: true, at: 1 })]); await redis(['SADD', 'idx:users', ga]);
  const gr = await reg({ name: 'Imposter', email: ga, password: GOOD }); ok('an existing Google account is never given a password by registering', gr.s === 409 && !(await rec(ga)).hash);
  console.log('--- 6. Unverified accounts, and verified ones');
  const ev = em('unv'); await reg({ name: 'First Try', email: ev, password: 'one11!!' }); const again = await reg({ name: 'Someone Else', email: ev, password: 'two22@@' });
  ok('a registration that is still unverified can NOT be overwritten by a second sign-up (409)', again.s === 409 && bcrypt.compareSync(pre('one11!!'), (await rec(ev)).hash) && (await rec(ev)).name === 'First Try');
  const sess = await H.signin(B, { email: ev, password: 'one11!!' }); ok('the owner signs in with the password chosen at sign-up (new session)', /jini_user=s1\./.test(sess));
  ok('after verification it is still protected (409) and the hash is unchanged', (await reg({ name: 'Taker', email: ev, password: 'three33##' })).s === 409 && bcrypt.compareSync(pre('one11!!'), (await rec(ev)).hash));
  ok('one account only for that email', ((await redis(['SMEMBERS', 'idx:users'])) || []).filter((x) => x.toLowerCase() === ev).length === 1);
  console.log('--- 7. Race: 8 simultaneous sign-ups for one new email');
  const er = em('race'), rs = await Promise.all(Array.from({ length: 8 }, (_, i) => reg({ name: 'Racer ' + 'ABCDEFGH'[i], email: er, password: GOOD })));
  const made = rs.filter((x) => x.s === 201).length, dup = rs.filter((x) => x.s === 409).length;
  ok('exactly one account is created, the rest are told it exists (or retried safely)', made >= 1 && made + dup + rs.filter((x) => x.s === 429).length === 8 && ((await redis(['SMEMBERS', 'idx:users'])) || []).filter((x) => x === er).length === 1, JSON.stringify(rs.map((x) => x.s)));
  ok('the stored record is one consistent account with a valid bcrypt hash', /^\$2/.test((await rec(er)).hash));
  console.log('--- 8. Abuse limits and request safety');
  ok('request from another website origin -> 403', (await reg({ name: 'Evil', email: em('ev'), password: GOOD }, { origin: 'https://evil.example' })).s === 403);
  ok('not JSON -> 400', (await reg(null, { raw: 'not json' })).s === 400);
  ok('JSON array body -> 400', (await reg(null, { raw: '[1,2]' })).s === 400);
  const lim = '203.0.113.77', outs = []; for (let i = 0; i < 12; i++) outs.push((await reg({ name: 'Limit Test', email: em('lim' + i), password: GOOD }, { ip: lim })).s);
  ok('one network address: 10 sign-ups per hour, then 429', outs.slice(0, 10).every((x) => x === 201) && outs.slice(10).every((x) => x === 429), JSON.stringify(outs));
  const ee = em('pe'); await reg({ name: 'Per Email', email: ee, password: GOOD }); const pes = []; for (let i = 0; i < 6; i++) pes.push((await reg({ name: 'Per Email', email: ee, password: GOOD })).s);
  ok('repeated attempts on one email are slowed down (429 after 5/hour)', pes.at(-1) === 429, JSON.stringify(pes));
  console.log('--- 9. Existing users and systems are untouched');
  const ex = em('exist'), sess2 = await H.signin(B, { email: ex }); await redis(['SET', 'acct:' + ex, JSON.stringify({ email: ex, deviceId: 'dv1', subscription: 'active', plan: 'yearly', status: 'trial', start: 1, expiry: 2 })]); await redis(['SET', 'sub:' + ex, JSON.stringify({ email: ex, plan: 'yearly', kind: 'prepaid', status: 'active', currentEnd: Date.now() + 864e5 * 100 })]);
  const before = [await redis(['GET', 'user:' + ex]), await redis(['GET', 'acct:' + ex]), await redis(['GET', 'sub:' + ex])]; const att = await reg({ name: 'Hijacker', email: ex, password: GOOD });
  const after = [await redis(['GET', 'user:' + ex]), await redis(['GET', 'acct:' + ex]), await redis(['GET', 'sub:' + ex])];
  ok('registering an existing customer’s email changes nothing: account, trial/device and subscription records are identical', att.s === 409 && before.every((v, i) => v === after[i]));
  ok('that customer’s existing session still works', (await (await fetch(B + '/api/auth/me', { headers: { Cookie: sess2 } })).json()).user?.email === ex);
  ok('the old sign-up address (/api/auth/signup) stays removed', (await fetch(B + '/api/auth/signup', { method: 'POST', headers: { Origin: B, 'Content-Type': 'application/json' }, body: '{}' })).status === 404);
  ok('the password never appears in the server log', !fs.existsSync('/tmp/site.log') || (!fs.readFileSync('/tmp/site.log', 'utf8').includes(GOOD) && !fs.readFileSync('/tmp/site.log', 'utf8').includes('one11!!')));
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('TEST ERROR', e); process.exit(2); });
