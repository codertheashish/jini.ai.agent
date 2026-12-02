'use client';
import { useEffect, useState } from 'react';
// Site-wide announcement bar controlled from Admin. A visitor can dismiss it; it comes back when the admin changes the message.
export default function Announcement({ a }) {
  const [hide, setHide] = useState(true), key = a ? 'jini_ann_' + a.id : '';
  useEffect(() => { try { setHide(!!a && a.dismissible && localStorage.getItem(key) === '1'); } catch { setHide(false); } }, [a, key]);
  if (!a || hide) return null;
  return (<div role="region" aria-label="Announcement" style={{ background: 'var(--panel)', borderBottom: '1px solid var(--line)', padding: '10px 16px', textAlign: 'center', fontSize: '.92rem', display: 'flex', gap: 12, justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap' }}>
    <span>{a.text}</span>{a.linkText && a.linkUrl && <a href={a.linkUrl} style={{ color: 'var(--cyan)', fontWeight: 600 }}>{a.linkText}</a>}
    {a.dismissible && <button type="button" aria-label="Dismiss announcement" onClick={() => { try { localStorage.setItem(key, '1'); } catch {} setHide(true); }} style={{ background: 'none', border: 0, color: 'var(--mute)', cursor: 'pointer', fontSize: '1.1rem' }}>×</button>}
  </div>);
}
