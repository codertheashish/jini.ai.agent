'use client';
import { useState, useEffect, useRef } from 'react';
import { api } from './AdminKit';
// Shrinks a chosen image in the browser (max 640px wide JPEG) so it fits the 400 KB thumbnail limit.
async function shrink(file) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not read that image.')); i.src = URL.createObjectURL(file); });
  const w = Math.min(640, img.naturalWidth), h = Math.round(img.naturalHeight * (w / img.naturalWidth)), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h); URL.revokeObjectURL(img.src);
  return new Promise((res) => c.toBlob((b) => res(b), 'image/jpeg', 0.82));
}
const EMPTY = { id: '', title: '', description: '', url: '', category: '', published: false };
export default function TutorialsPanel() {
  const [d, setD] = useState(null), [f, setF] = useState(null), [thumb, setThumb] = useState(null), [msg, setMsg] = useState({ t: '', ok: true }), [busy, setBusy] = useState(false), [newCat, setNewCat] = useState(''), fileRef = useRef(null);
  const say = (t, ok = true) => setMsg({ t, ok });
  const load = async () => { try { setD(await api('/api/admin/tutorials')); } catch (e) { say(e.message, false); } };
  useEffect(() => { load(); }, []);
  const act = async (body, ok) => { setBusy(true); say(''); try { const r = await api('/api/admin/tutorials', 'POST', body); setD(r); if (ok) say(ok); return r; } catch (e) { say(e.message, false); return null; } finally { setBusy(false); } };
  async function save(e) {
    e.preventDefault(); setBusy(true); say('');
    try {
      const r = await api('/api/admin/tutorials', 'POST', { action: f.id ? 'update' : 'create', ...f }), id = f.id || r.id; setD(r);
      if (thumb) { const fd = new FormData(); fd.set('id', id); fd.set('file', thumb, 'thumb.jpg'); const x = await fetch('/api/admin/tutorials/thumb', { method: 'POST', body: fd }), j = await x.json().catch(() => ({})); if (!x.ok) throw new Error(j.error || 'Thumbnail upload failed.'); await load(); }
      say(f.id ? 'Tutorial updated.' : 'Tutorial added.'); setF(null); setThumb(null);
    } catch (e) { say(e.message, false); } setBusy(false);
  }
  async function pick(e) { const file = e.target.files[0]; if (!file) return; try { setThumb(await shrink(file)); } catch (x) { say(x.message, false); } }
  if (!d) return <p>{msg.t || 'Loading…'}</p>;
  const cats = d.categories;
  return (<>
    <p role="status" className={msg.ok ? 'ok' : 'err'}>{msg.t}</p>
    {!f && <button className="btn p" onClick={() => { setF({ ...EMPTY, category: cats[0] }); setThumb(null); say(''); }}>Add tutorial</button>}
    {f && <form className="card" onSubmit={save} style={{ marginTop: 14 }}><h3>{f.id ? 'Edit tutorial' : 'Add tutorial'}</h3>
      <label>Video title<input required maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
      <label>Description<textarea rows={3} maxLength={1000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
      <label>YouTube video URL<input required placeholder="https://www.youtube.com/watch?v=…" maxLength={200} value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></label>
      <label>Category<select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{cats.map((c) => <option key={c}>{c}</option>)}</select></label>
      <div className="srow" style={{ padding: 0, gap: 8 }}><input aria-label="New category" placeholder="New category name" maxLength={40} value={newCat} onChange={(e) => setNewCat(e.target.value)} /><button type="button" className="btn sm" disabled={!newCat.trim() || busy} onClick={async () => { const r = await act({ action: 'add_category', name: newCat }); if (r) { setF({ ...f, category: newCat.trim() }); setNewCat(''); } }}>Add category</button></div>
      <label>Thumbnail (optional, PNG/JPG/WebP)<input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} /></label>
      {thumb && <p><img alt="New thumbnail preview" src={URL.createObjectURL(thumb)} style={{ maxWidth: 220, borderRadius: 8 }} /></p>}
      {f.id && d.items.find((t) => t.id === f.id)?.thumbAt && !thumb && <p><img alt="Current thumbnail" src={`/api/tutorial-thumb/${f.id}?v=${d.items.find((t) => t.id === f.id).thumbAt}`} style={{ maxWidth: 220, borderRadius: 8 }} /> <button type="button" className="btn sm" onClick={async () => { await fetch('/api/admin/tutorials/thumb?id=' + f.id, { method: 'DELETE' }); await load(); say('Thumbnail removed.'); }}>Remove thumbnail</button></p>}
      <label><input type="checkbox" style={{ width: 'auto' }} checked={f.published} onChange={(e) => setF({ ...f, published: e.target.checked })} /> Published (visible to visitors)</label>
      <div className="cta"><button className="btn p" disabled={busy}>{busy ? 'Saving…' : 'Save tutorial'}</button><button type="button" className="btn" onClick={() => { setF(null); setThumb(null); }}>Cancel</button></div></form>}
    {d.legacy.length > 0 && <div className="card" style={{ marginTop: 14 }}><p>{d.legacy.length} tutorial(s) from the older GitHub list are still showing on the website. <button className="btn sm" disabled={busy} onClick={() => act({ action: 'import_legacy' }, 'Imported. You can now edit them here.')}>Import them here</button></p></div>}
    <h3 style={{ marginTop: 24 }}>Tutorials ({d.items.length})</h3>
    {d.items.length === 0 ? <div className="empty">No tutorials yet. Click “Add tutorial”.</div> : d.items.map((t, i) => <div className="card" key={t.id} style={{ marginTop: 12 }}>
      <div className="srow" style={{ padding: 0, alignItems: 'flex-start' }}><div style={{ display: 'flex', gap: 12 }}>{t.thumbAt && <img alt="" src={`/api/tutorial-thumb/${t.id}?v=${t.thumbAt}`} width={96} style={{ borderRadius: 6, objectFit: 'cover' }} />}<div><b>{t.title}</b> <small>· {t.category} · {t.published ? 'Published' : 'Draft'}</small><br /><small>{t.url}</small></div></div></div>
      <div className="cta" style={{ marginTop: 10 }}><button className="btn sm" onClick={() => { setF({ id: t.id, title: t.title, description: t.description || '', url: t.url, category: t.category, published: t.published }); setThumb(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Edit</button>
        <button className="btn sm" disabled={busy} onClick={() => act({ action: 'toggle', id: t.id, published: !t.published }, t.published ? 'Unpublished. Visitors no longer see it.' : 'Published. It is now on the Tutorials page.')}>{t.published ? 'Unpublish' : 'Publish'}</button>
        <button className="btn sm" disabled={busy || i === 0} onClick={() => act({ action: 'move', id: t.id, dir: 'up' })} aria-label="Move up">↑</button><button className="btn sm" disabled={busy || i === d.items.length - 1} onClick={() => act({ action: 'move', id: t.id, dir: 'down' })} aria-label="Move down">↓</button>
        <button className="btn sm" disabled={busy} onClick={() => confirm(`Delete “${t.title}”? This cannot be undone.`) && act({ action: 'delete', id: t.id, confirm: true }, 'Deleted.')}>Delete</button></div></div>)}</>);
}
