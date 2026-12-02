'use client';
import { useState, useRef } from 'react';
import { WindowsIcon, AppleIcon } from './Icons';
import { useUser, goLogin } from '@/lib/useUser';
import { useDismiss } from './Dismiss';
const items = (dl) => [['Windows', dl?.windows && '/api/download/windows', <WindowsIcon key="w" />], ['macOS', dl?.macos && '/api/download/macos', <AppleIcon key="a" />]]; // personalised, account-linked download (the real installer URL stays on the server)
// Not signed in -> login page. Signed in -> real download if a URL exists, otherwise a "being prepared" note.
function useDownload(onSoon) {
  const user = useUser();
  return (n, url) => () => { if (!user) return goLogin(); if (url) window.location.assign(url); else onSoon(n); };
}
export function DownloadButtons({ dl }) {
  const [msg, setMsg] = useState('');
  const act = useDownload((n) => { setMsg(`The Jini installer for ${n} is being prepared. Please check back shortly.`); setTimeout(() => setMsg(''), 4000); });
  return (<div><div className="cta">{items(dl).map(([n, u, ic]) => <button key={n} type="button" className="btn p dlb" onClick={act(n, u)}>{ic}<span>Download for {n}</span></button>)}</div>
    <p role="status" className="soonmsg">{msg}</p></div>);
}
export function Stores({ dl, onDone }) {
  const [msg, setMsg] = useState('');
  const act = useDownload((n) => { setMsg(`The Jini installer for ${n} is being prepared. Please check back shortly.`); setTimeout(() => setMsg(''), 4000); });
  return (<>{items(dl).map(([n, u, ic]) => <button key={n} type="button" className="store" onClick={() => { act(n, u)(); onDone?.(); }}>{ic}<span><small>{'Download for'}</small>{n}</span></button>)}
    <p role="status" className="soonmsg">{msg}</p></>);
}
export function DownloadMenu({ dl }) {
  const ref = useRef(null); useDismiss(ref);
  return <details ref={ref} className="dd"><summary className="btn p sm">Download</summary><div className="ddp"><Stores dl={dl} onDone={() => { if (ref.current) ref.current.open = false; }} /></div></details>;
}
