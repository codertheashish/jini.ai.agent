'use client';
import { useState } from 'react';
// Tutorials page grid. Videos with a thumbnail load the player only after a click (faster page, fewer requests). Videos without one keep the original inline player.
function Card({ v }) {
  const [play, setPlay] = useState(false), src = `https://www.youtube-nocookie.com/embed/${v.videoId}`;
  return (<div>{v.thumb && !play
    ? <button type="button" className="vid" onClick={() => setPlay(true)} aria-label={`Play: ${v.title}`} style={{ position: 'relative', padding: 0, border: 0, cursor: 'pointer', background: `#000 url(${v.thumb}) center/cover no-repeat`, display: 'block', width: '100%' }}><span aria-hidden="true" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: '2.6rem', color: '#fff', textShadow: '0 2px 12px #000' }}>▶</span></button>
    : <iframe className="vid" loading="lazy" title={v.title} src={src + (play ? '?autoplay=1' : '')} allow="autoplay; encrypted-media" allowFullScreen />}
    <h3 style={{ marginTop: 10, fontSize: '1.05rem' }}>{v.title}</h3>{v.category && <small style={{ color: 'var(--mute)' }}>{v.category}</small>}
    {v.description && <p style={{ marginTop: 6, fontSize: '.95rem', whiteSpace: 'pre-line' }}>{v.description}</p>}</div>);
}
export default function TutorialGrid({ items, categories }) {
  const [cat, setCat] = useState(''), shown = cat ? items.filter((t) => t.category === cat) : items;
  return (<>{categories.length > 1 && <div className="cta" style={{ marginBottom: 20 }} role="group" aria-label="Filter by category"><button type="button" className={'btn sm' + (cat ? '' : ' p')} onClick={() => setCat('')}>All</button>{categories.map((c) => <button key={c} type="button" className={'btn sm' + (cat === c ? ' p' : '')} onClick={() => setCat(c)}>{c}</button>)}</div>}
    <div className="dl">{shown.map((v) => <Card key={v.id} v={v} />)}</div></>);
}
