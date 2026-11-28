'use client';
import { useRef, useState, useEffect } from 'react';
export default function Carousel({ shots }) {
  const tr = useRef(null), dlg = useRef(null), [i, setI] = useState(0), [big, setBig] = useState(null), n = shots.length;
  const go = (k) => { const el = tr.current, t = Math.max(0, Math.min(n - 1, k)); el.scrollTo({ left: t * el.clientWidth, behavior: 'smooth' }); };
  const onScroll = () => { const el = tr.current; setI(Math.round(el.scrollLeft / el.clientWidth)); };
  useEffect(() => { if (big && dlg.current && !dlg.current.open) dlg.current.showModal(); }, [big]);
  return (<div className="car" role="region" aria-roledescription="carousel" aria-label="Application screenshots">
    <div className="cwrap">
      <button type="button" className="cbtn prev" aria-label="Previous screenshot" disabled={i === 0} onClick={() => go(i - 1)}>‹</button>
      <div className="track" ref={tr} onScroll={onScroll} tabIndex={0} onKeyDown={(e) => { if (e.key === 'ArrowRight') go(i + 1); if (e.key === 'ArrowLeft') go(i - 1); }}>
        {shots.map((s, k) => <figure className="slide" key={s.id} aria-label={`${k + 1} of ${n}`}>
          <button type="button" className="zoom" onClick={() => setBig(s)} aria-label={`Enlarge: ${s.title}`}><img src={s.file} alt={`${s.title}${s.description ? '. ' + s.description : ''}`} loading={k < 2 ? 'eager' : 'lazy'} draggable="false" /></button>
          <figcaption><b>{s.title}</b><span className="catl">{s.category}</span>{s.description && <><br />{s.description}</>}</figcaption></figure>)}
      </div>
      <button type="button" className="cbtn next" aria-label="Next screenshot" disabled={i >= n - 1} onClick={() => go(i + 1)}>›</button>
    </div>
    <div className="cnav"><span className="cnt" aria-live="polite">{i + 1} / {n}</span>
      <div className="dots">{shots.map((s, k) => <button type="button" key={s.id} className={k === i ? 'on' : ''} aria-label={`Go to screenshot ${k + 1}`} aria-current={k === i} onClick={() => go(k)} />)}</div></div>
    {big && <dialog ref={dlg} className="lb" onClose={() => setBig(null)} onClick={(e) => { if (e.target === dlg.current) dlg.current.close(); }}>
      <button type="button" className="lbx" aria-label="Close preview" onClick={() => dlg.current.close()}>×</button><img src={big.file} alt={big.title} /><p>{big.title}</p></dialog>}
  </div>);
}
