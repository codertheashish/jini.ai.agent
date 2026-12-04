import './globals.css';
import Link from 'next/link';
import { Space_Grotesk, Inter } from 'next/font/google';
import { getSite } from '@/lib/cmsContent';
import Announcement from '@/components/Announcement';
import { Social } from '@/components/Icons';
import { Stores, DownloadMenu } from '@/components/Downloads';
import AuthNav from '@/components/AuthNav';
import MobileMenu from '@/components/MobileMenu';
const head = Space_Grotesk({ subsets: ['latin'], variable: '--font-head' });
const body = Inter({ subsets: ['latin'], variable: '--font-body' });
export const metadata = {
  metadataBase: new URL('https://jini-ai-agent.vercel.app'),
  title: { default: 'JINI AI — Your desktop AI agent', template: '%s | JINI AI' },
  description: 'Jini is an intelligent desktop AI agent that understands Hindi, Hinglish and English voice and helps you interact with your digital world.',
  openGraph: { title: 'JINI AI', description: 'Your AI. Your Voice. Your Digital Companion.', type: 'website' },
};
export const viewport = { themeColor: '#08060b' };
export const dynamic = 'force-dynamic'; // content comes from the admin panel (Redis), so render on request
export default async function Root({ children }) {
  const S = await getSite(), dl = S.downloadFlags, CREATOR = S.creator; // dl = which installers exist (yes/no), never their web addresses
  return (<html lang="en" className={`${head.variable} ${body.variable}`}><body>
    {S.preview && <div style={{ position: 'sticky', top: 0, zIndex: 50, background: '#9b5cff', color: '#fff', padding: '8px 16px', textAlign: 'center', fontSize: '.9rem' }}>Preview: you are seeing unpublished changes. Visitors do not see this. <a href="/api/admin/preview?off=1" style={{ color: '#fff', fontWeight: 700 }}>Exit preview</a></div>}
    <Announcement a={S.announcement} />
    <a className="skip" href="#main">Skip to content</a>
    <header className="top"><div className="wrap bar">
      <Link href="/" className="logo"><img src="/jini-icon.png" alt="" width="30" height="30" />{S.brand}</Link>
      <nav className="d" aria-label="Main">{S.nav.map(([h, l]) => <Link key={h} href={h}>{l}</Link>)}</nav>
      <div className="hact"><AuthNav /><DownloadMenu dl={dl} /><MobileMenu nav={S.nav} /></div>
    </div></header>
    <main id="main">{children}</main>
    <footer><div className="wrap">
      <div className="fcols">
        {S.footer.map(([t, links]) => <div key={t}><h4>{t}</h4>{links.map(([h, l]) => <Link key={h} href={h}>{l}</Link>)}</div>)}
        <div><h4>{S.t('footer.get')}</h4><Stores dl={dl} /></div>
      </div>
      <div className="fbot">
        <div className="who"><img src="/jini-icon.png" alt="" width="40" height="40" /><div><b>{S.brand}</b><br />© {new Date().getFullYear()} {CREATOR.name}. {S.t('footer.tagline')}</div></div>
        <Social c={CREATOR} />
      </div>
    </div></footer>
  </body></html>);
}
