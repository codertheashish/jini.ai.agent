import Link from 'next/link';
import { Icon } from '@/components/Icons';
import { CAN_DO } from '@/lib/content';
export const metadata = { title: 'What is Jini and how it works', description: 'What Jini is, how it works, and what it can do.' };
const STEPS = [['Install Jini Desktop', 'Download the installer for your system from this website and install it.'], ['Activate with your account', 'Sign in on this website and link your device with the code shown in the app. Your 7-day free trial starts at your first activation.'], ['Talk or type', 'Use your voice (wake word or push-to-talk) or text.'], ['Jini processes your request', 'Your request is handled with Google Gemini, using your own API key.'], ['Jini answers or acts', 'You get a spoken or written reply, or Jini performs a supported action on your computer.'], ['Use the assistant features', 'Reminders, web search, file and app control, memory and more.']];
export default function Page() {
  return (<>
    <section className="section" id="what"><div className="wrap"><h1 className="t" style={{ fontSize: 'clamp(2.2rem,5vw,3.4rem)' }}>What is Jini?</h1>
      <p className="lead">Jini is a personal AI desktop agent. You talk to it naturally, by voice or text, and it helps with everyday computer tasks and productivity, powered by Google Gemini.</p></div></section>
    <section className="section alt" id="how"><div className="wrap"><h2 className="t">How Jini works</h2><p className="lead">From install to answer, in six steps.</p>
      <ol className="steps6">{STEPS.map(([t, d], i) => <li className="card" key={t}><span className="n">{i + 1}</span><h3>{t}</h3><p>{d}</p></li>)}</ol></div></section>
    <section className="section" id="can-do"><div className="wrap"><h2 className="t">What can Jini do?</h2><p className="lead">Capabilities of the current Jini Desktop app. Some features can vary by operating system.</p>
      <div className="grid">{CAN_DO.map(([ic, t, d]) => <div className="card" key={t}><div className="ic"><Icon n={ic} /></div><h3>{t}</h3><p>{d}</p></div>)}</div></div></section>
    <section className="section alt"><div className="wrap"><h2 className="t">Free trial</h2><p className="lead" style={{ marginBottom: 20 }}>Every device gets one 7-day free trial. After the trial, choose a plan on the Plans page to keep using Jini.</p>
      <Link className="btn p" href="/plans">View plans</Link></div></section></>);
}
