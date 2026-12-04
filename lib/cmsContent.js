import { cache } from 'react';
import crypto from 'crypto';
import { cookies } from 'next/headers';
import { cmd, dbReady } from './redis';
import { isAdmin } from './auth';
import { PAGES, CREATOR } from './content';
import { DEF, FIELD, DEFAULT_NAV, FOOTER_COLS } from './cmsFields';
import site from '@/content/site.json';
// Editable website content, stored in Redis as overrides on top of the built-in defaults.
//   cms:content:draft  = what the admin is editing (visible only in preview)
//   cms:content:pub    = what the live website shows
//   cms:content:snaps  = previous published versions (rollback)    cms:backup:initial = one-time backup of the original content
export const PREVIEW_COOKIE = 'jini_preview';
export const EMPTY = () => ({ text: {}, nav: null, footer: null, pages: {}, announcement: null, downloads: {} });
const okUrl = (u) => /^(https:\/\/\S+|\/(?!\/)\S*|mailto:\S+)$/i.test(u);
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n);
const link = (a) => (Array.isArray(a) ? [str(a[0], 300).trim(), str(a[1], 80).trim()] : null);
// Validates and normalises a whole content document. Returns { doc } or { error }. Unknown keys are rejected, never stored.
export function sanitize(inp) {
  const d = EMPTY(); if (!inp || typeof inp !== 'object') return { error: 'Invalid content.' };
  for (const [k, v] of Object.entries(inp.text || {})) {
    const f = FIELD[k]; if (!f) return { error: `Unknown field: ${k}` }; if (typeof v !== 'string') return { error: `Invalid value for ${f.label}.` };
    const s = str(v, f.type === 'long' ? 2000 : 300).trim();
    if (f.type === 'url' && s && !okUrl(s)) return { error: `${f.label}: links must start with https:// or / (or mailto:).` };
    if (s !== f.def) d.text[k] = s; // same as the default = no override
  }
  if (inp.nav) {
    if (!Array.isArray(inp.nav) || inp.nav.length > 12) return { error: 'Navigation: up to 12 links.' };
    const n = inp.nav.map(link); if (n.some((x) => !x || !x[1] || !okUrl(x[0]))) return { error: 'Navigation: every link needs a label and a URL starting with https:// or /.' };
    if (JSON.stringify(n) !== JSON.stringify(DEFAULT_NAV)) d.nav = n;
  }
  if (inp.footer) {
    if (!Array.isArray(inp.footer) || inp.footer.length > 6) return { error: 'Footer: up to 6 columns.' };
    const f = inp.footer.map((c) => (Array.isArray(c) && Array.isArray(c[1]) && c[1].length <= 12 ? [str(c[0], 60).trim(), c[1].map(link)] : null));
    if (f.some((c) => !c || !c[0] || c[1].some((x) => !x || !x[1] || !okUrl(x[0])))) return { error: 'Footer: every column needs a title and links with a label and a URL starting with https:// or /.' };
    if (JSON.stringify(f) !== JSON.stringify(FOOTER_COLS)) d.footer = f;
  }
  for (const [slug, p] of Object.entries(inp.pages || {})) {
    if (!PAGES[slug]) return { error: `Unknown page: ${slug}` }; if (!p || !Array.isArray(p.body) || p.body.length > 40) return { error: `Page ${slug}: up to 40 sections.` };
    const body = p.body.map((r) => (Array.isArray(r) ? [str(r[0], 200).trim(), str(r[1], 8000).trim()] : null));
    if (body.some((r) => !r || !r[0])) return { error: `Page ${slug}: every section needs a heading.` };
    const v = { title: str(p.title, 120).trim(), desc: str(p.desc, 400).trim(), body }; if (!v.title) return { error: `Page ${slug}: title is required.` };
    if (JSON.stringify(v) !== JSON.stringify({ title: PAGES[slug].title, desc: PAGES[slug].desc, body: PAGES[slug].body })) d.pages[slug] = v;
  }
  const a = inp.announcement;
  if (a && typeof a === 'object' && (a.text || a.on)) {
    const text = str(a.text, 300).trim(), linkText = str(a.linkText, 40).trim(), linkUrl = str(a.linkUrl, 300).trim();
    if (linkUrl && !okUrl(linkUrl)) return { error: 'Announcement link must start with https:// or /.' }; if (linkText && !linkUrl) return { error: 'Add a link for the announcement button.' };
    d.announcement = { on: !!a.on && !!text, text, linkText, linkUrl, dismissible: a.dismissible !== false, id: crypto.createHash('sha1').update(text + linkUrl).digest('hex').slice(0, 10) };
  }
  for (const k of ['windows', 'macos']) { const u = (inp.downloads || {})[k]; if (typeof u === 'string') { const s = str(u, 500).trim(); if (s && !/^https:\/\/\S+$/i.test(s)) return { error: `Download link for ${k} must start with https://` }; if (s !== (site.downloads?.[k] || '')) d.downloads[k] = s; } }
  return { doc: d };
}
const parse = (v) => { try { const o = v ? JSON.parse(v) : null; return o ? { ...EMPTY(), ...o } : EMPTY(); } catch { return EMPTY(); } };
export const loadDoc = async (which) => parse(await cmd(['GET', 'cms:content:' + which]));
let memo = { at: 0, doc: null };
export const clearMemo = () => { memo = { at: 0, doc: null }; };
async function loadPub() { if (memo.doc && Date.now() - memo.at < 4000) return memo.doc; const doc = await loadDoc('pub'); memo = { at: Date.now(), doc }; return doc; }
export async function ensureBackup() {
  if (await cmd(['GET', 'cms:backup:initial'])) return false;
  await cmd(['SET', 'cms:backup:initial', JSON.stringify({ at: Date.now(), note: 'Original content before the first CMS change', site, defaults: DEF, pages: PAGES, nav: DEFAULT_NAV, footer: FOOTER_COLS, creator: CREATOR })]); return true;
}
export async function publishDraft() {
  const draft = await cmd(['GET', 'cms:content:draft']) || JSON.stringify(EMPTY()), old = await cmd(['GET', 'cms:content:pub']);
  await cmd(['LPUSH', 'cms:content:snaps', JSON.stringify({ t: Date.now(), doc: parse(old) })]); await cmd(['LTRIM', 'cms:content:snaps', 0, 29]);
  await cmd(['SET', 'cms:content:pub', draft]); clearMemo();
}
function build(doc, preview) {
  const t = (k) => (doc.text && Object.hasOwn(doc.text, k) ? doc.text[k] : DEF[k]);
  const page = (slug) => { const b = PAGES[slug]; if (!b) return null; const o = doc.pages?.[slug]; return o ? { ...b, ...o } : b; };
  const a = doc.announcement; const social = {}; for (const k of ['email', 'github', 'linkedin', 'instagram', 'youtube']) social[k] = t('social.' + k);
  return { t, page, preview, doc, nav: doc.nav || DEFAULT_NAV, footer: doc.footer || FOOTER_COLS, downloads: { ...(site.downloads || {}), ...(doc.downloads || {}) }, downloadFlags: { windows: !!({ ...(site.downloads || {}), ...(doc.downloads || {}) }).windows, macos: !!({ ...(site.downloads || {}), ...(doc.downloads || {}) }).macos }, // flags only: the real installer address must never be sent to the browser
    announcement: a && a.on && a.text ? a : null, creator: { ...CREATOR, ...social }, brand: t('brand.name') };
}
// One call per request. Visitors get the published content; a signed-in admin with the preview cookie gets the draft.
export const getSite = cache(async () => {
  if (!dbReady()) return build(EMPTY(), false);
  try {
    const wantPreview = !!(await cookies()).get(PREVIEW_COOKIE)?.value && (await isAdmin());
    return build(wantPreview ? await loadDoc('draft') : await loadPub(), wantPreview);
  } catch { return build(EMPTY(), false); } // never break the website if Redis is unreachable: show the built-in content
});
