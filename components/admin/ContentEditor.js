'use client';
import { useState, useEffect, useMemo } from 'react';
import { api } from './AdminKit';
import { FIELDS, GROUPS, DEFAULT_NAV, FOOTER_COLS } from '@/lib/cmsFields';
import { PAGES } from '@/lib/content';
const clone = (x) => JSON.parse(JSON.stringify(x));
const SUB = [['text', 'Text and buttons'], ['nav', 'Navigation'], ['footer', 'Footer links'], ['pages', 'Pages'], ['announce', 'Announcement'], ['downloads', 'Downloads'], ['media', 'Media'], ['versions', 'Backups and history']];
function Rows({ rows, set, labels = ['Label', 'Link'] }) { // list of [href, label]
  const mv = (i, d) => { const a = [...rows], j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set(a); };
  return (<>{rows.map((r, i) => <div key={i} className="srow" style={{ gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
    <input aria-label={labels[0]} placeholder={labels[0]} value={r[1]} onChange={(e) => set(rows.map((x, k) => (k === i ? [x[0], e.target.value] : x)))} style={{ flex: '1 1 160px' }} />
    <input aria-label={labels[1]} placeholder={labels[1]} value={r[0]} onChange={(e) => set(rows.map((x, k) => (k === i ? [e.target.value, x[1]] : x)))} style={{ flex: '2 1 220px' }} />
    <button type="button" className="btn sm" onClick={() => mv(i, -1)} aria-label="Move up">↑</button><button type="button" className="btn sm" onClick={() => mv(i, 1)} aria-label="Move down">↓</button>
    <button type="button" className="btn sm" onClick={() => set(rows.filter((_, k) => k !== i))} aria-label="Remove">✕</button></div>)}
    <button type="button" className="btn sm" onClick={() => set([...rows, ['/', '']])}>Add link</button></>);
}
export default function ContentEditor() {
  const [d, setD] = useState(null), [doc, setDoc] = useState(null), [sub, setSub] = useState('text'), [msg, setMsg] = useState({ t: '', ok: true }), [busy, setBusy] = useState(false), [q, setQ] = useState(''), [grp, setGrp] = useState(GROUPS[0]), [slug, setSlug] = useState('about'), [media, setMedia] = useState('');
  const say = (t, ok = true) => setMsg({ t, ok });
  async function load() { try { const r = await api('/api/admin/content'); setD(r); setDoc(r.draft); } catch (e) { say(e.message, false); } }
  useEffect(() => { load(); }, []);
  const run = async (fn, okMsg) => { setBusy(true); say(''); try { const r = await fn(); if (okMsg) say(okMsg); return r; } catch (e) { say(e.message, false); return null; } finally { setBusy(false); } };
  const save = () => run(async () => { const r = await api('/api/admin/content', 'PUT', { doc }); setDoc(r.doc); setD((x) => ({ ...x, draft: r.doc, dirty: JSON.stringify(r.doc) !== JSON.stringify(x.published) })); return r; }, 'Draft saved. The live website has not changed yet.');
  const preview = async () => { const r = await save(); if (r) { await run(() => api('/api/admin/preview', 'POST', {})); window.open('/', '_blank'); } };
  const publish = async () => { if (!confirm('Publish the draft? It goes live on the website right away. The current live version is kept in history so you can roll back.')) return; const r = await save(); if (r) { await run(() => api('/api/admin/content', 'POST', { action: 'publish', confirm: true }), 'Published. The live website now shows these changes.'); load(); } };
  const discard = async () => { if (!confirm('Throw away all unpublished changes?')) return; await run(() => api('/api/admin/content', 'POST', { action: 'discard' }), 'Draft reset to the live version.'); load(); };
  const restore = async (index) => { if (!confirm('Load this version into your draft? Nothing goes live until you publish.')) return; const r = await run(() => api('/api/admin/content', 'POST', { action: 'restore', index }), 'Loaded into the draft. Review it, then publish.'); if (r) { setDoc(r.doc); load(); } };
  const fields = useMemo(() => FIELDS.filter((f) => f.group === grp && (!q || (f.label + f.def).toLowerCase().includes(q.toLowerCase()))), [grp, q]);
  if (!doc || !d) return <p>{msg.t || 'Loading…'}</p>;
  const text = (k) => (Object.hasOwn(doc.text, k) ? doc.text[k] : FIELDS.find((f) => f.k === k).def);
  const setText = (k, v) => setDoc({ ...doc, text: { ...doc.text, [k]: v } }), reset = (k) => { const t = { ...doc.text }; delete t[k]; setDoc({ ...doc, text: t }); };
  const nav = doc.nav || DEFAULT_NAV, foot = doc.footer || FOOTER_COLS, ann = doc.announcement || { on: false, text: '', linkText: '', linkUrl: '', dismissible: true };
  const pg = doc.pages[slug] || { title: PAGES[slug].title, desc: PAGES[slug].desc, body: clone(PAGES[slug].body) };
  const setPg = (v) => setDoc({ ...doc, pages: { ...doc.pages, [slug]: v } });
  const dl = (k) => (typeof doc.downloads[k] === 'string' ? doc.downloads[k] : d.defaultsDownloads[k] || '');
  const dirty = JSON.stringify(doc) !== JSON.stringify(d.published);
  return (<>
    <div className="card" style={{ position: 'sticky', top: 64, zIndex: 5 }}><b>{dirty ? 'Unpublished changes' : 'Everything is published'}</b> <small>Save a draft, preview it privately, then publish. Visitors only see published content.</small>
      <div className="cta" style={{ marginTop: 10 }}><button className="btn sm" disabled={busy} onClick={save}>Save draft</button><button className="btn sm" disabled={busy} onClick={preview}>Preview</button><button className="btn sm p" disabled={busy} onClick={publish}>Publish</button><button className="btn sm" disabled={busy} onClick={discard}>Discard changes</button></div>
      <p role="status" className={msg.ok ? 'ok' : 'err'}>{msg.t}</p></div>
    <div className="tabs" role="tablist" aria-label="Website content" style={{ margin: '14px 0' }}>{SUB.map(([k, l]) => <button key={k} role="tab" aria-selected={sub === k} className="tab" onClick={() => setSub(k)}>{l}</button>)}</div>
    {sub === 'text' && (<><div className="srow" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 12 }}><select aria-label="Group" value={grp} onChange={(e) => setGrp(e.target.value)}>{GROUPS.map((g) => <option key={g}>{g}</option>)}</select><input aria-label="Search" placeholder="Search text…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <p className="cap">Empty button text hides that button. “Reset” returns a field to the original text.</p>
      {fields.map((f) => <div key={f.k} className="card" style={{ marginBottom: 10 }}><label>{f.label}{Object.hasOwn(doc.text, f.k) && <small> · edited</small>}
        {f.type === 'long' ? <textarea rows={3} maxLength={2000} value={text(f.k)} onChange={(e) => setText(f.k, e.target.value)} /> : <input maxLength={300} value={text(f.k)} onChange={(e) => setText(f.k, e.target.value)} />}</label>
        {Object.hasOwn(doc.text, f.k) && <button className="btn sm" onClick={() => reset(f.k)}>Reset to original</button>}</div>)}</>)}
    {sub === 'nav' && (<><p className="cap">Top menu links (desktop and mobile). Use /page, /#section or https://…</p><Rows rows={nav} set={(r) => setDoc({ ...doc, nav: r })} /><p><button className="btn sm" onClick={() => setDoc({ ...doc, nav: null })}>Reset navigation to original</button></p></>)}
    {sub === 'footer' && (<><p className="cap">Footer columns and their links.</p>{foot.map((c, ci) => <div className="card" key={ci} style={{ marginBottom: 10 }}><label>Column title<input value={c[0]} maxLength={60} onChange={(e) => setDoc({ ...doc, footer: foot.map((x, k) => (k === ci ? [e.target.value, x[1]] : x)) })} /></label>
      <Rows rows={c[1]} set={(r) => setDoc({ ...doc, footer: foot.map((x, k) => (k === ci ? [x[0], r] : x)) })} /></div>)}
      <p><button className="btn sm" onClick={() => setDoc({ ...doc, footer: null })}>Reset footer links to original</button></p></>)}
    {sub === 'pages' && (<><select aria-label="Page" value={slug} onChange={(e) => setSlug(e.target.value)}>{Object.keys(PAGES).map((s) => <option key={s} value={s}>{PAGES[s].title} (/{s})</option>)}</select>
      <div className="card" style={{ marginTop: 12 }}><label>Page title<input maxLength={120} value={pg.title} onChange={(e) => setPg({ ...pg, title: e.target.value })} /></label><label>Short description<input maxLength={400} value={pg.desc} onChange={(e) => setPg({ ...pg, desc: e.target.value })} /></label>
        {pg.body.map((r, i) => <div key={i} style={{ borderTop: '1px solid var(--line)', paddingTop: 10, marginTop: 10 }}><label>{slug === 'faq' ? 'Question' : 'Section heading'}<input maxLength={200} value={r[0]} onChange={(e) => setPg({ ...pg, body: pg.body.map((x, k) => (k === i ? [e.target.value, x[1]] : x)) })} /></label>
          <label>{slug === 'faq' ? 'Answer' : 'Text'}<textarea rows={3} maxLength={8000} value={r[1]} onChange={(e) => setPg({ ...pg, body: pg.body.map((x, k) => (k === i ? [x[0], e.target.value] : x)) })} /></label>
          <button className="btn sm" disabled={i === 0} onClick={() => { const b = [...pg.body];[b[i - 1], b[i]] = [b[i], b[i - 1]]; setPg({ ...pg, body: b }); }}>↑</button> <button className="btn sm" disabled={i === pg.body.length - 1} onClick={() => { const b = [...pg.body];[b[i + 1], b[i]] = [b[i], b[i + 1]]; setPg({ ...pg, body: b }); }}>↓</button> <button className="btn sm" onClick={() => setPg({ ...pg, body: pg.body.filter((_, k) => k !== i) })}>Remove</button></div>)}
        <p><button className="btn sm" onClick={() => setPg({ ...pg, body: [...pg.body, ['New section', '']] })}>Add section</button> {doc.pages[slug] && <button className="btn sm" onClick={() => { const p = { ...doc.pages }; delete p[slug]; setDoc({ ...doc, pages: p }); }}>Reset this page to original</button>}</p></div></>)}
    {sub === 'announce' && (<div className="card"><label><input type="checkbox" checked={!!ann.on} onChange={(e) => setDoc({ ...doc, announcement: { ...ann, on: e.target.checked } })} /> Show the announcement bar on every page</label>
      <label>Message<input maxLength={300} value={ann.text} onChange={(e) => setDoc({ ...doc, announcement: { ...ann, text: e.target.value } })} /></label><label>Link text (optional)<input maxLength={40} value={ann.linkText} onChange={(e) => setDoc({ ...doc, announcement: { ...ann, linkText: e.target.value } })} /></label>
      <label>Link (https://… or /page)<input maxLength={300} value={ann.linkUrl} onChange={(e) => setDoc({ ...doc, announcement: { ...ann, linkUrl: e.target.value } })} /></label>
      <label><input type="checkbox" checked={ann.dismissible !== false} onChange={(e) => setDoc({ ...doc, announcement: { ...ann, dismissible: e.target.checked } })} /> Visitors can close it</label></div>)}
    {sub === 'downloads' && (<div className="card"><p className="cap">Installer links used by every Download button. Empty = “being prepared”. These apply as soon as you publish.</p>{[['windows', 'Windows installer URL'], ['macos', 'macOS installer URL']].map(([k, l]) => <label key={k}>{l}<input maxLength={500} placeholder="https://…" value={dl(k)} onChange={(e) => setDoc({ ...doc, downloads: { ...doc.downloads, [k]: e.target.value } })} /></label>)}</div>)}
    {sub === 'media' && (<div className="card"><p className="cap">Upload an image (PNG, JPG or WebP, under 4 MB) to use in a section (Sections tab) or anywhere you can paste a link. It is saved to your GitHub repository, so it appears on the website after the automatic redeploy (about a minute). Videos: paste a YouTube link in a section.</p>
      <input type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => { const f = e.target.files[0]; if (!f) return; const fd = new FormData(); fd.set('file', f); setBusy(true); const r = await fetch('/api/admin/media', { method: 'POST', body: fd }), j = await r.json().catch(() => ({})); setBusy(false); if (r.ok) { setMedia(j.url); say('Uploaded. Copy the link below.'); } else say(j.error || 'Upload failed.', false); e.target.value = ''; }} />
      {media && <p>Link: <code>{media}</code></p>}</div>)}
    {sub === 'versions' && (<div className="card"><p><a className="btn sm" href="/api/admin/content?export=1">Download full backup (JSON)</a></p><p className="cap">The original content is backed up automatically the first time you save. Each publish keeps the previous live version (last 30).</p>
      <p><button className="btn sm" onClick={() => restore('original')}>Load original content into draft</button></p>
      {d.snapshots.length === 0 ? <p>No earlier published versions yet.</p> : d.snapshots.map((t, i) => <p key={i}>{new Date(t).toLocaleString()} <button className="btn sm" onClick={() => restore(i)}>Load into draft</button></p>)}</div>)}
  </>);
}
