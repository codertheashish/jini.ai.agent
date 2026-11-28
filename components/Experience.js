'use client';
import { useState } from 'react';
import Avatar from './Avatar';
import Carousel from './Carousel';
const STATES = [['Listening', 'listening', 'Jini hears your wake word or push-to-talk and starts capturing your voice.'], ['Thinking', 'thinking', 'Your request is processed with Gemini and any tools Jini needs.'], ['Speaking', 'speaking', 'Jini answers out loud while the interface shows the reply.']];
export default function Experience({ shots }) {
  const [s, setS] = useState(0); const [all, setAll] = useState(false);
  const [name, mode, desc] = STATES[s];
  const shot = shots.find((x) => x.category === name);
  const gallery = shots.filter((x) => x.category === 'Gallery'); const list = all ? gallery : gallery.slice(0, 6);
  return (<>
    <div className="tabs" role="tablist" aria-label="Jini states">
      {STATES.map(([n], i) => <button key={n} role="tab" aria-selected={i === s} className="tab" onClick={() => setS(i)}>{n}</button>)}
    </div>
    <div className="state" role="tabpanel">
      <div className="win"><div className="tb"><b /><b /><b /><span>Jini AI — {name}</span></div>
        {shot ? <img className="shot" src={shot.file} alt={`${shot.title}: Jini ${name.toLowerCase()}`} loading="lazy" />
          : <div className="shot demo"><Avatar state={mode} small follow={false} /><p className="cap">Live illustration of this state</p></div>}
      </div>
      <div><h3>{name}</h3><p className="lead" style={{ margin: '12px 0 0' }}>{shot?.description || desc}</p></div>
    </div>
    <h3 style={{ margin: '64px 0 20px' }}>App preview</h3>
    {shots.length === 0 ? <div className="empty">No screenshots yet.</div> : <Carousel shots={shots} />}
  </>);
}
