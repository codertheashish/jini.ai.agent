'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
export async function api(url, method = 'GET', body) {
  const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Request failed'); return j;
}
const T = (ms) => (ms ? new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const REASON = { wrong_password: 'Wrong password', unknown_email: 'Unknown email', deactivated: 'Account deactivated', google_account: 'Google account', google_failed: 'Google error', signup: 'Sign-up' };
function useLoad(url) {
  const [d, setD] = useState(null), [e, setE] = useState('');
  const load = useCallback(async () => { try { setD(await api(url)); setE(''); } catch (x) { setE(x.message); } }, [url]);
  useEffect(() => { load(); }, [load]);
  return [d, e, load];
}
const Pill = ({ ok, children }) => <span className={`pill${ok ? '' : ' off'}`}>{children}</span>;
function Pager({ d, set }) {
  if (!d) return null;
  return <div className="pager"><button className="btn sm" disabled={d.page <= 1} onClick={() => set(d.page - 1)}>Previous</button><span>Page {d.page} of {d.pages} · {d.total} total</span><button className="btn sm" disabled={d.page >= d.pages} onClick={() => set(d.page + 1)}>Next</button></div>;
}
// Confirmation dialog for sensitive operations. c = { title, body, label, typed?, run }
function Confirm({ c, onClose }) {
  const ref = useRef(null), [t, setT] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { const d = ref.current; if (c && !d.open) { setT(''); d.showModal(); } if (!c && d.open) d.close(); }, [c]);
  return (<dialog ref={ref} className="modal" onClose={onClose}>{c && <><h3>{c.title}</h3><p>{c.body}</p>
    {c.typed && <label>Type <b>{c.typed}</b> to confirm<input value={t} onChange={(e) => setT(e.target.value)} autoFocus autoComplete="off" /></label>}
    <div className="cta" style={{ marginTop: 16 }}><button className="btn" onClick={onClose}>Cancel</button><button className="btn p" disabled={busy || (c.typed && t.trim().toLowerCase() !== c.typed.toLowerCase())} onClick={async () => { setBusy(true); await c.run(t.trim().toLowerCase()); setBusy(false); onClose(); }}>{c.label || 'Confirm'}</button></div></>}</dialog>);
}
const TABS = [['dashboard', 'Dashboard'], ['users', 'Users'], ['logins', 'Login monitor'], ['website', 'Website'], ['plans', 'Plans and pricing'], ['payments', 'Payments'], ['activations', 'Activations'], ['tutorials', 'Tutorials'], ['sections', 'Sections'], ['devices', 'Accounts and devices'], ['content', 'Content'], ['activity', 'Activity log'], ['integrations', 'Google Sheets']];
export const AdminNav = ({ tab, setTab, onLogout }) => (<div className="anav"><h1>Admin</h1><div className="tabs" role="tablist" aria-label="Admin sections">
  {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className="tab" onClick={() => setTab(k)}>{l}</button>)}<button className="tab" onClick={onLogout}>Sign out</button></div></div>);
function LoginTable({ rows }) {
  if (!rows.length) return <div className="empty">No login activity yet.</div>;
  return (<div className="atable"><table><thead><tr><th>Time</th><th>Name</th><th>Email</th><th>Method</th><th>Status</th><th>IP address</th></tr></thead><tbody>
    {rows.map((r, i) => <tr key={i}><td>{T(r.t)}</td><td>{r.name || '—'}</td><td>{r.email || '—'}</td><td>{r.method === 'google' ? 'Google' : 'Email'}</td><td><Pill ok={r.ok}>{r.ok ? 'Success' : 'Failed'}</Pill>{r.reason ? <small> {REASON[r.reason] || r.reason}</small> : null}</td><td>{r.ip}</td></tr>)}</tbody></table></div>);
}
export function Dashboard({ setTab }) {
  const [d, e] = useLoad('/api/admin/stats');
  if (e) return <p className="err">{e}</p>; if (!d) return <p>Loading…</p>;
  const S = [['Total users', d.users.total], ['Active accounts', d.users.active], ['Inactive (deactivated)', d.users.inactive], ['New in 7 days', d.users.new7], ['Signed in, last 30 days', d.users.signedIn30], ['Successful logins, 24h', d.logins.ok24], ['Failed logins, 24h', d.logins.fail24], ['Successful logins, 7 days', d.logins.ok7], ['Unique users, 7 days', d.logins.unique7], ['Google / Email, 7 days', `${d.logins.google7} / ${d.logins.email7}`]];
  return (<><div className="astats">{S.map(([k, v]) => <div className="stat" key={k}><small>{k}</small><b>{v}</b></div>)}</div>
    <h2>Recent login activity</h2><LoginTable rows={d.recent} /><p><button className="btn sm" onClick={() => setTab('logins')}>See all login activity</button></p>
    <p className="cap">Google Sheets: {d.sheets.configured ? `connected${d.sheets.failed ? `, ${d.sheets.failed} rows waiting to retry` : ''}` : 'not configured'}.</p></>);
}
export function Users({ onHistory }) {
  const [f, setF] = useState({ q: '', status: 'all', method: 'all', page: 1 }), [qi, setQi] = useState(''), [msg, setMsg] = useState(''), [temp, setTemp] = useState(null), [confirm, setConfirm] = useState(null);
  const [d, e, load] = useLoad(`/api/admin/users?${new URLSearchParams({ ...f, size: 10 })}`);
  useEffect(() => { const h = setTimeout(() => setF((x) => (x.q === qi ? x : { ...x, q: qi, page: 1 })), 300); return () => clearTimeout(h); }, [qi]);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v, page: k === 'page' ? v : 1 }));
  async function act(action, u, extra = {}) { try { const j = await api('/api/admin/users', 'POST', { action, email: u.email, confirm: true, ...extra }); setMsg(''); setTemp(j.tempPassword ? { email: u.email, pw: j.tempPassword } : null); if (!j.tempPassword) setMsg(`Done: ${action.replace('_', ' ')} for ${u.email}.`); load(); } catch (x) { setMsg(x.message); } }
  const ask = (u, action) => setConfirm(action === 'reset_password'
    ? { title: 'Set a temporary password?', body: `A new temporary password will be created for ${u.email} and shown to you once. Any earlier password stops working and they are signed out everywhere. Give it to them securely; they sign in with it and can change it in My profile.`, label: 'Set temporary password', run: () => act(action, u) }
    : action === 'revoke_sessions'
    ? { title: 'Sign this user out everywhere?', body: `Every browser and device where ${u.name || u.email} is signed in to the website will be signed out. They can sign in again with their password or Google.`, label: 'Sign out everywhere', run: () => act(action, u) }
    : { title: `${action === 'deactivate' ? 'Deactivate' : 'Activate'} this account?`, body: action === 'deactivate' ? `${u.email} will be signed out and blocked from logging in and from using Jini Desktop until you activate it again.` : `${u.email} will be able to log in again.`, label: action === 'deactivate' ? 'Deactivate' : 'Activate', run: () => act(action, u) });
  return (<><div className="afilters"><input placeholder="Search name or email" value={qi} onChange={(e) => setQi(e.target.value)} aria-label="Search users" />
    <select value={f.status} onChange={(e) => set('status', e.target.value)} aria-label="Status"><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
    <select value={f.method} onChange={(e) => set('method', e.target.value)} aria-label="Login method"><option value="all">All methods</option><option value="email">Email</option><option value="google">Google</option></select>
    <button className="btn sm" onClick={async () => { try { const j = await api('/api/admin/users', 'POST', { action: 'rescan' }); setMsg(`Rescanned: ${j.found} accounts found.`); load(); } catch (x) { setMsg(x.message); } }}>Rebuild user list</button></div>
    <p role="status" className={msg.startsWith('Done') || msg.startsWith('Rescanned') ? 'ok' : 'err'}>{msg}</p>
    {temp && <div className="card"><b>Temporary password for {temp.email}</b> (shown only once)<p><code>{temp.pw}</code> <button className="btn sm" onClick={() => navigator.clipboard?.writeText(temp.pw)}>Copy</button></p></div>}
    {e && <p className="err">{e}</p>}{!d ? <p>Loading…</p> : !d.rows.length ? <div className="empty">No users match.</div> :
      <div className="atable"><table><thead><tr><th>User</th><th>Method</th><th>Joined</th><th>Last login</th><th>Logins</th><th>Trial</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {d.rows.map((u) => <tr key={u.email}><td><b>{u.name || '—'}</b><br /><small>{u.email}</small></td><td>{u.method === 'google' ? 'Google' : 'Email'}</td><td>{T(u.created)}</td><td>{T(u.lastLogin)}</td><td>{u.logins}</td><td>{u.trial.replace('_', ' ')}{u.daysLeft != null && u.trial === 'trial_active' ? ` (${u.daysLeft}d)` : ''}</td><td><Pill ok={!u.disabled}>{u.disabled ? 'Inactive' : 'Active'}</Pill></td>
          <td className="acts"><button className="btn sm" onClick={() => onHistory(u.email)}>History</button><button className="btn sm" onClick={() => ask(u, u.disabled ? 'activate' : 'deactivate')}>{u.disabled ? 'Activate' : 'Deactivate'}</button><button className="btn sm" onClick={() => ask(u, 'revoke_sessions')}>Sign out everywhere</button><button className="btn sm" onClick={() => ask(u, 'reset_password')}>Set temporary password</button></td></tr>)}</tbody></table></div>}
    <Pager d={d} set={(p) => set('page', p)} /><Confirm c={confirm} onClose={() => setConfirm(null)} /></>);
}
export function Logins({ email, clear }) {
  const [f, setF] = useState({ q: '', status: 'all', method: 'all', page: 1 });
  const [d, e] = useLoad(`/api/admin/logins?${new URLSearchParams({ ...f, email: email || '', size: 15 })}`);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v, page: k === 'page' ? v : 1 }));
  return (<><div className="afilters"><input placeholder="Search name, email or IP" value={f.q} onChange={(e) => set('q', e.target.value)} aria-label="Search logins" />
    <select value={f.status} onChange={(e) => set('status', e.target.value)} aria-label="Status"><option value="all">Success and failed</option><option value="success">Success only</option><option value="failed">Failed only</option></select>
    <select value={f.method} onChange={(e) => set('method', e.target.value)} aria-label="Method"><option value="all">All methods</option><option value="email">Email</option><option value="google">Google</option></select>
    {email && <button className="btn sm" onClick={clear}>History of {email} ✕</button>}</div>
    {e && <p className="err">{e}</p>}{!d ? <p>Loading…</p> : <><p className="cap">{d.okCount} successful and {d.failCount} failed in this view.</p><LoginTable rows={d.rows} /><Pager d={d} set={(p) => set('page', p)} /></>}</>);
}
function SectionForm({ init, onSave, onCancel }) {
  const [v, setV] = useState({ title: '', body: '', buttonText: '', buttonUrl: '', image: '', imageAlt: '', video: '', ...init }), k = (n) => (e) => setV({ ...v, [n]: e.target.value });
  return (<form className="card" onSubmit={(e) => { e.preventDefault(); onSave(v); }}><label>Title<input value={v.title} onChange={k('title')} maxLength={120} required /></label>
    <label>Text (leave a blank line between paragraphs)<textarea value={v.body} onChange={k('body')} rows={5} maxLength={4000} /></label>
    <label>Image link (optional: https://… or an uploaded /uploads/… path)<input value={v.image} onChange={k('image')} maxLength={300} /></label><label>Image description for accessibility (optional)<input value={v.imageAlt} onChange={k('imageAlt')} maxLength={160} /></label><label>YouTube video link (optional)<input value={v.video} onChange={k('video')} maxLength={200} placeholder="https://youtu.be/…" /></label>
    <label>Button text (optional)<input value={v.buttonText} onChange={k('buttonText')} maxLength={40} /></label><label>Button link (https://… or /page)<input value={v.buttonUrl} onChange={k('buttonUrl')} maxLength={300} /></label>
    <div className="cta"><button className="btn p">Save section</button><button type="button" className="btn" onClick={onCancel}>Cancel</button></div></form>);
}
export function Sections() {
  const [d, e, load] = useLoad('/api/admin/sections'), [edit, setEdit] = useState(null), [msg, setMsg] = useState(''), [confirm, setConfirm] = useState(null);
  const call = async (method, body, url = '/api/admin/sections') => { try { await api(url, method, body); setMsg(''); setEdit(null); load(); return true; } catch (x) { setMsg(x.message); return false; } };
  if (e) return <p className="err">{e}</p>; if (!d) return <p>Loading…</p>; const L = d.sections;
  return (<><p className="cap">The home page shows enabled sections in this order, between the top banner and the footer. Changes appear on the live website right away.</p>
    <p role="alert" className="err">{msg}</p>
    {L.map((s, i) => <div className="card srow" key={s.id}><div><b>{s.title}</b> <Pill ok={s.enabled}>{s.enabled ? 'Visible' : 'Hidden'}</Pill> <small>{s.type === 'builtin' ? 'Built-in' : 'Custom'}</small></div>
      <div className="acts"><button className="btn sm" disabled={i === 0} aria-label={`Move ${s.title} up`} onClick={() => call('PUT', { id: s.id, action: 'move', dir: -1 })}>↑</button><button className="btn sm" disabled={i === L.length - 1} aria-label={`Move ${s.title} down`} onClick={() => call('PUT', { id: s.id, action: 'move', dir: 1 })}>↓</button>
        <button className="btn sm" onClick={() => call('PUT', { id: s.id, action: 'toggle', enabled: !s.enabled })}>{s.enabled ? 'Disable' : 'Enable'}</button>
        {s.type === 'custom' && <><button className="btn sm" onClick={() => setEdit(s)}>Edit</button><button className="btn sm" onClick={() => setConfirm({ title: 'Delete this section?', body: `“${s.title}” will be removed from the website permanently.`, label: 'Delete', run: () => call('DELETE', undefined, `/api/admin/sections?id=${s.id}&confirm=true`) })}>Delete</button></>}</div></div>)}
    {edit ? <SectionForm init={edit} onCancel={() => setEdit(null)} onSave={(v) => call(edit.id ? 'PUT' : 'POST', edit.id ? { ...v, id: edit.id, action: 'update' } : v)} /> : <p><button className="btn p" onClick={() => setEdit({})}>Add section</button> <small>New sections start hidden. Enable them when ready.</small></p>}
    <Confirm c={confirm} onClose={() => setConfirm(null)} /></>);
}
export function ActivityLog() {
  const [p, setP] = useState(1), [d, e] = useLoad(`/api/admin/logs?page=${p}&size=20`);
  if (e) return <p className="err">{e}</p>; if (!d) return <p>Loading…</p>; if (!d.rows.length) return <div className="empty">No admin actions recorded yet.</div>;
  return (<><div className="atable"><table><thead><tr><th>Time</th><th>Action</th><th>Affected</th><th>Details</th><th>IP address</th></tr></thead><tbody>{d.rows.map((r, i) => <tr key={i}><td>{T(r.t)}</td><td>{r.action}</td><td>{r.target || '—'}</td><td>{r.details || '—'}</td><td>{r.ip}</td></tr>)}</tbody></table></div><Pager d={d} set={setP} /></>);
}
export function SheetLinks() {
  const [d] = useLoad('/api/admin/sheets');
  const B = [['logins', 'Website logins'], ['trial', 'Free trial users'], ['monthly', 'Monthly'], ['yearly', 'Yearly'], ['lifetime', 'Lifetime']];
  if (!d) return null;
  return (<div className="slinks"><span>Open in Google Sheets:</span>{d.configured && d.links ? B.map(([k, l]) => <a key={k} className="btn sm" href={d.links[k].url} target="_blank" rel="noopener noreferrer" title={d.links[k].exists ? '' : 'This tab appears after the first entry or after “Refresh plan sheets”.'}>{l}</a>) : <small>Connect Google Sheets to enable these buttons (see the Google Sheets tab).</small>}</div>);
}
export function Integrations() {
  const [d, e, load] = useLoad('/api/admin/sheets'), [msg, setMsg] = useState('');
  const run = async (action) => { try { const j = await api('/api/admin/sheets', 'POST', { action }); setMsg(action === 'sync' ? (j.ok ? 'Plan sheets refreshed.' : 'Failed: ' + j.error) : action === 'test' ? (j.ok ? 'Test row sent to your sheet.' : 'Failed: ' + j.error) : `Retried: ${j.sent} sent, ${j.remaining} still failing.`); load(); } catch (x) { setMsg(x.message); } };
  if (e) return <p className="err">{e}</p>; if (!d) return <p>Loading…</p>;
  return (<><div className="card"><h3>Google Sheets</h3><p>Status: <Pill ok={d.configured}>{d.configured ? 'Configured' : 'Not configured'}</Pill> · Rows waiting to retry: <b>{d.failed}</b></p>{d.lastError && <p className="err">Last error: {d.lastError}</p>}
    <div className="cta"><button className="btn p" disabled={!d.configured} onClick={() => run('test')}>Send test row</button><button className="btn" disabled={!d.configured || !d.failed} onClick={() => run('retry')}>Retry failed rows</button><button className="btn" disabled={!d.configured} onClick={() => run('sync')}>Refresh plan sheets</button></div><p role="status">{msg}</p></div>
    <div className="card"><h3>How to connect</h3><ol><li>In Google Cloud, enable the Google Sheets API and create a service account with a JSON key.</li><li>Create a Google Sheet and share it (Editor) with the service account email.</li><li>In Vercel, set <code>GOOGLE_SERVICE_ACCOUNT_EMAIL</code>, <code>GOOGLE_PRIVATE_KEY</code> and <code>GOOGLE_SHEET_ID</code>, then redeploy.</li></ol><p className="cap">The “Logins” and “Events” tabs are created automatically. If Google is unreachable, logins still work and rows wait here for a retry.</p></div></>);
}
