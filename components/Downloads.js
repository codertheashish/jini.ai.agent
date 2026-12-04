'use client';
import { useState, useRef, useEffect } from 'react';
import { WindowsIcon, AppleIcon } from './Icons';
import { useUser, goLogin } from '@/lib/useUser';
import { useDismiss } from './Dismiss';
import PlanPicker from './PlanPicker';
const items = (dl) => [['Windows', dl?.windows && '/api/download/windows', <WindowsIcon key="w" />], ['macOS', dl?.macos && '/api/download/macos', <AppleIcon key="a" />]]; // the real installer URL stays on the server
const osKey = (n) => (n === 'macOS' ? 'macos' : 'windows');
// Not signed in -> login page. Signed in -> ALWAYS the plan picker first (the server decides whether the download is allowed). No installer yet -> "being prepared".
function useDownload(onSoon, auto = '', reason = '') {
  const user = useUser(), [pick, setPick] = useState(null);
  const open = (n) => setPick({ os: osKey(n), name: n });
  useEffect(() => { if (auto && user) open(auto === 'macos' ? 'macOS' : 'Windows'); }, [auto, !!user]);
  const act = (n, url) => () => { if (!user) return goLogin(); if (url) open(n); else onSoon(n); };
  const modal = pick ? <PlanPicker os={pick.os} name={pick.name} notice={reason === 'expired' ? 'That download link expired. Please choose a plan again.' : reason === 'plan' ? 'Please choose a plan to download.' : ''} onClose={() => setPick(null)} /> : null;
  return [act, modal];
}
export function DownloadButtons({ dl }) {
  const [msg, setMsg] = useState('');
  const [act, modal] = useDownload((n) => { setMsg(`The Jini installer for ${n} is being prepared. Please check back shortly.`); setTimeout(() => setMsg(''), 4000); });
  return (<div><div className="cta">{items(dl).map(([n, u, ic]) => <button key={n} type="button" className="btn p dlb" onClick={act(n, u)}>{ic}<span>Download for {n}</span></button>)}</div>
    <p role="status" className="soonmsg">{msg}</p>{modal}</div>);
}
export function Stores({ dl, onDone }) {
  const [msg, setMsg] = useState('');
  const [act, modal] = useDownload((n) => { setMsg(`The Jini installer for ${n} is being prepared. Please check back shortly.`); setTimeout(() => setMsg(''), 4000); });
  return (<>{items(dl).map(([n, u, ic]) => <button key={n} type="button" className="store" onClick={() => { act(n, u)(); onDone?.(); }}>{ic}<span><small>{'Download for'}</small>{n}</span></button>)}
    <p role="status" className="soonmsg">{msg}</p>{modal}</>);
}
export function DownloadMenu({ dl }) {
  const ref = useRef(null); useDismiss(ref);
  return <details ref={ref} className="dd"><summary className="btn p sm">Download</summary><div className="ddp"><Stores dl={dl} onDone={() => { if (ref.current) ref.current.open = false; }} /></div></details>;
}
// One button for the /downloads page. `auto` opens the picker straight away (the server sends people here when a download link is missing or used up).
export function DownloadOne({ n, auto = false, reason = '' }) {
  const [act, modal] = useDownload(() => {}, auto ? osKey(n) : '', reason);
  return (<><button type="button" className="btn p" onClick={act(n, '/api/download/' + osKey(n))}>Download for {n}</button>{modal}</>);
}
