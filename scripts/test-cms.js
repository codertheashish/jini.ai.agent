// Integration test for the website content layer (drafts, preview, publish, rollback). Needs mock redis + the site with the same SESSION_SECRET.
const crypto = require('crypto');
const B = process.env.BASE || 'http://localhost:3333', S = process.env.SESSION_SECRET;
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };
const A = (() => { const v = String(Date.now() + 36e5); return 'jini_admin=' + v + '.' + crypto.createHmac('sha256', S).update(v).digest('hex'); })();
async function call(path, { method = 'GET', body, cookie, origin = B } = {}) {
  const h = { 'Content-Type': 'application/json' }; if (cookie) h.Cookie = cookie; if (origin) h.Origin = origin;
  const r = await fetch(B + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined }); const text = await r.text(); let json = {}; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text };
}
const page = async (p, cookie) => (await fetch(B + p, { headers: cookie ? { Cookie: cookie } : {} })).text();
const put = (doc, cookie = A) => call('/api/admin/content', { method: 'PUT', cookie, body: { doc } });
const EMPTY = { text: {}, nav: null, footer: null, pages: {}, announcement: null, downloads: {} };
(async () => {
  const NEW = 'Brand new hero ' + Date.now().toString(36);
  console.log('--- 1. Defaults and authorization');
  ok('home page shows the original hero text', (await page('/')).includes('Your AI. Your Voice. Your Digital Companion.'));
  ok('GET content without admin -> 401', (await call('/api/admin/content')).status === 401);
  ok('PUT content without admin -> 401', (await put(EMPTY, '')).status === 401);
  ok('publish without admin -> 401', (await call('/api/admin/content', { method: 'POST', body: { action: 'publish', confirm: true } })).status === 401);
  ok('write from another origin -> 403', (await call('/api/admin/content', { method: 'PUT', cookie: A, origin: 'https://evil.example', body: { doc: EMPTY } })).status === 403);
  ok('media upload without admin -> 401', (await call('/api/admin/media', { method: 'POST' })).status === 401);
  console.log('--- 2. Validation');
  ok('unknown field rejected', (await put({ ...EMPTY, text: { 'evil.key': 'x' } })).status === 400);
  ok('javascript: link rejected', (await put({ ...EMPTY, text: { 'hero.btn1.url': 'javascript:alert(1)' } })).status === 400);
  ok('bad nav link rejected', (await put({ ...EMPTY, nav: [['javascript:alert(1)', 'x']] })).status === 400);
  ok('unknown page rejected', (await put({ ...EMPTY, pages: { nope: { title: 't', desc: '', body: [] } } })).status === 400);
  ok('non-https download link rejected', (await put({ ...EMPTY, downloads: { windows: 'http://x.co/a.exe' } })).status === 400);
  console.log('--- 3. Draft does not change the live site');
  const draft = { ...EMPTY, text: { 'hero.title': NEW, 'hero.btn1': '', 'strip.0': 'Custom chip <b>x</b>' }, nav: [['/', 'Start'], ['/plans', 'Pricing']], pages: { about: { title: 'About us (edited)', desc: 'd', body: [['Heading X', 'Body X']] } },
    announcement: { on: true, text: 'Big news today', linkText: 'Read', linkUrl: '/plans', dismissible: true }, downloads: { windows: 'https://example.com/jini-setup.exe' } };
  const sv = await put(draft); ok('draft saved', sv.status === 200);
  ok('live home unchanged while draft only', !(await page('/')).includes(NEW));
  console.log('--- 4. Preview');
  const PV = A + '; jini_preview=1';
  const ph = await page('/', PV); ok('admin preview shows the draft', ph.includes(NEW) && ph.includes('Preview: you are seeing unpublished changes'));
  ok('preview cookie without admin session shows nothing', !(await page('/', 'jini_preview=1')).includes(NEW));
  ok('admin without preview cookie sees live content', !(await page('/', A)).includes(NEW));
  console.log('--- 5. Publish');
  ok('publish needs confirmation flag', (await call('/api/admin/content', { method: 'POST', cookie: A, body: { action: 'publish' } })).status === 400);
  ok('publish works', (await call('/api/admin/content', { method: 'POST', cookie: A, body: { action: 'publish', confirm: true } })).status === 200);
  const live = await page('/');
  ok('live hero heading updated without redeploy', live.includes(NEW));
  ok('empty button text hides the button', !live.includes('How Jini Works</a>') && live.includes('What Can Jini Do?'));
  ok('text is escaped (no raw HTML injection)', live.includes('Custom chip &lt;b&gt;x&lt;/b&gt;') && !live.includes('<b>x</b>'));
  ok('navigation override shown', live.includes('>Start</a>') && live.includes('>Pricing</a>'));
  ok('announcement bar shown', live.includes('Big news today'));
  ok('edited page shown on live site', (await page('/about')).includes('About us (edited)') && (await page('/about')).includes('Body X'));
  { const dp = await page('/downloads'); ok('download override takes effect (Windows shows Available now) without exposing the installer address', dp.includes('Available now.') && !dp.includes('https://example.com/jini-setup.exe')); }
  ok('unedited pages keep original text', (await page('/faq')).includes('Is Jini available to download?'));
  console.log('--- 6. Sections with image and video');
  const sec = await call('/api/admin/sections', { method: 'POST', cookie: A, body: { title: 'Media section', body: 'Hello', image: '/uploads/abc.png', imageAlt: 'Alt text', video: 'https://youtu.be/dQw4w9WgXcQ' } });
  ok('section with image + video created', sec.status === 200); const id = sec.json.sections.find((s) => s.title === 'Media section').id;
  ok('bad image link rejected', (await call('/api/admin/sections', { method: 'POST', cookie: A, body: { title: 'x', image: 'javascript:alert(1)' } })).status === 400);
  ok('non-YouTube video rejected', (await call('/api/admin/sections', { method: 'POST', cookie: A, body: { title: 'x', video: 'https://evil.example/v' } })).status === 400);
  await call('/api/admin/sections', { method: 'PUT', cookie: A, body: { id, action: 'toggle', enabled: true } });
  const h2 = await page('/'); ok('section shows image and YouTube video', h2.includes('/uploads/abc.png') && h2.includes('youtube-nocookie.com/embed/dQw4w9WgXcQ'));
  await call('/api/admin/sections?id=' + id + '&confirm=true', { method: 'DELETE', cookie: A });
  console.log('--- 7. Backup and rollback');
  const ex = await call('/api/admin/content?export=1', { cookie: A }); ok('full backup export includes the original content', !!ex.json.originalBackup && ex.json.originalBackup.defaults['hero.title'] === 'Your AI. Your Voice. Your Digital Companion.');
  const st = await call('/api/admin/content', { cookie: A }); ok('previous live version kept in history', st.json.snapshots.length >= 1 && st.json.dirty === false);
  ok('restore original into draft', (await call('/api/admin/content', { method: 'POST', cookie: A, body: { action: 'restore', index: 'original' } })).status === 200);
  ok('restore does not change live site by itself', (await page('/')).includes(NEW));
  await call('/api/admin/content', { method: 'POST', cookie: A, body: { action: 'publish', confirm: true } });
  const back = await page('/'); ok('after publishing the original, the site is back to its original text', back.includes('Your AI. Your Voice. Your Digital Companion.') && back.includes('How Jini Works') && !back.includes('Big news today'));
  ok('about page restored', (await page('/about')).includes('A desktop AI agent'));
  console.log('--- 8. Discard and history');
  await put({ ...EMPTY, text: { 'hero.title': 'Temp draft' } }); await call('/api/admin/content', { method: 'POST', cookie: A, body: { action: 'discard' } });
  ok('discard resets draft to live', (await call('/api/admin/content', { cookie: A })).json.dirty === false);
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
