import { Fragment } from 'react';
import Link from 'next/link';
import { getSections } from '@/lib/cms';
import Experience from '@/components/Experience';
import HeroAvatar from '@/components/HeroAvatar';
import { Icon, FEATURE_ICONS } from '@/components/Icons';
import { DownloadButtons } from '@/components/Downloads';
import { FEATURES } from '@/lib/content';
import site from '@/content/site.json';
const RULES = [['7 days free', 'Your trial starts when you first activate Jini on your computer.'], ['One computer per account', 'An account can be active on one computer at a time.'], ['One trial per computer', 'A new account or a reinstall does not start another trial.'], ['Then subscribe', 'When the 7 days end, Jini pauses until you subscribe.']];
const STEPS = [['Listens', 'Say the wake word or hold push-to-talk.'], ['Thinks', 'Your request goes to Gemini with your own API key, plus tools like web search when needed.'], ['Speaks', 'Jini answers out loud. Your chat history stays on your computer.']];
const BUILT = {
  experience: (alt, shots) => (
    <section className={`section${alt ? ' alt' : ''}`} id="experience"><div className="wrap">
      <h2 className="t">Listening. Thinking. Speaking.</h2>
      <p className="lead">The three states you see every time you talk to Jini.</p>
      <Experience shots={shots} />
    </div></section>
  ),
  features: (alt, shots) => (
    <section className={`section${alt ? ' alt' : ''}`} id="features"><div className="wrap">
      <h2 className="t">What Jini can do</h2>
      <p className="lead">Features of the Jini desktop app. Availability may vary by operating system.</p>
      <div className="grid">{FEATURES.map(([t, d], i) => <div key={t} className={`card${i === 0 ? ' wide' : ''}`}><div className="ic"><Icon n={FEATURE_ICONS[i]} /></div><h3>{t}</h3><p>{d}</p></div>)}</div>
    </div></section>
  ),
  how: (alt, shots) => (
    <section className={`section${alt ? ' alt' : ''}`}><div className="wrap">
      <h2 className="t">How it works</h2><p className="lead">From your voice to a spoken answer in three steps.</p>
      <div className="steps">{STEPS.map(([t, d], i) => <div className="card" key={t}><span className="n">{i + 1}</span><h3>{t}</h3><p>{d}</p></div>)}</div>
    </div></section>
  ),
  trial: (alt, shots) => (
    <section className={`section${alt ? ' alt' : ''}`} id="trial"><div className="wrap">
      <h2 className="t">Free for 7 days. Then subscribe.</h2><p className="lead">Simple rules, so everyone gets a fair trial.</p>
      <div className="rules">{RULES.map(([t, d], i) => <div className="card" key={t}><span className="n">{i + 1}</span><h3>{t}</h3><p>{d}</p></div>)}</div>
      <div className="cta" style={{ marginTop: 32 }}><Link className="btn p" href="/plans">See subscription plans</Link><Link className="btn" href="/what-is-jini">How Jini works</Link></div>
    </div></section>
  ),
};
function Custom({ s, alt }) {
  return (<section className={`section${alt ? ' alt' : ''}`} id={`s-${s.id}`}><div className="wrap"><h2 className="t">{s.title}</h2>
    {String(s.body || '').split(/\n{2,}/).filter(Boolean).map((p, i) => <p key={i} className="lead" style={{ maxWidth: 820, margin: '0 0 18px' }}>{p}</p>)}
    {s.buttonText && s.buttonUrl && <div className="cta" style={{ marginTop: 24 }}><a className="btn p" href={s.buttonUrl}>{s.buttonText}</a></div>}</div></section>);
}
export const dynamic = 'force-dynamic'; // sections come from the admin panel, so render on request
export default async function Home() {
  const sections = (await getSections()).filter((x) => x.enabled);
  const dl = site.downloads || {};
  const shots = site.screenshots.filter((s) => s.published);
  return (<>
    <section className="hero"><div className="wrap">
      <div>
        <span className="badge">Desktop AI agent · 7-day free trial</span>
        <h1>Your AI. Your Voice. Your Digital Companion.</h1>
        <p>Meet Jini — an intelligent desktop AI agent designed to understand, communicate, and help you interact with your digital world.</p>
        <DownloadButtons dl={dl} />
        <div className="cta" style={{ marginTop: 18 }}><Link className="btn" href="/what-is-jini#how">How Jini Works</Link><Link className="btn" href="/what-is-jini#can-do">What Can Jini Do?</Link></div>
        <p className="hint">Move your mouse — Jini follows you.</p>
      </div>
      <HeroAvatar />
    </div></section>
    <div className="strip"><div className="wrap">{['Voice conversation', 'Wake word', 'Push-to-talk', 'Local history', 'Web search', 'App control'].map((x) => <span key={x}>{x}</span>)}</div></div>
    {sections.map((x, i) => (x.type === 'custom' ? <Custom key={x.id} s={x} alt={i % 2 === 1} /> : BUILT[x.key] ? <Fragment key={x.id}>{BUILT[x.key](i % 2 === 1, shots)}</Fragment> : null))}
  </>);
}
