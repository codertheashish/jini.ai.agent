import { Fragment } from 'react';
import Link from 'next/link';
import { getSections } from '@/lib/cms';
import Experience from '@/components/Experience';
import HeroAvatar from '@/components/HeroAvatar';
import { Icon, FEATURE_ICONS } from '@/components/Icons';
import { DownloadButtons } from '@/components/Downloads';
import { FEATURES } from '@/lib/content';
import { getSite } from '@/lib/cmsContent';
import { HOME_RULES as RULES, HOME_STEPS as STEPS, STRIP } from '@/lib/cmsFields';
import site from '@/content/site.json';
const BUILT = {
  experience: (alt, shots, S) => (
    <section className={`section${alt ? ' alt' : ''}`} id="experience"><div className="wrap">
      <h2 className="t">{S.t('experience.title')}</h2>
      <p className="lead">{S.t('experience.lead')}</p>
      <Experience shots={shots} />
    </div></section>
  ),
  features: (alt, shots, S) => (
    <section className={`section${alt ? ' alt' : ''}`} id="features"><div className="wrap">
      <h2 className="t">{S.t('features.title')}</h2>
      <p className="lead">{S.t('features.lead')}</p>
      <div className="grid">{FEATURES.map(([t, d], i) => <div key={t} className={`card${i === 0 ? ' wide' : ''}`}><div className="ic"><Icon n={FEATURE_ICONS[i]} /></div><h3>{S.t(`features.${i}.t`)}</h3><p>{S.t(`features.${i}.d`)}</p></div>)}</div>
    </div></section>
  ),
  how: (alt, shots, S) => (
    <section className={`section${alt ? ' alt' : ''}`}><div className="wrap">
      <h2 className="t">{S.t('how.title')}</h2><p className="lead">{S.t('how.lead')}</p>
      <div className="steps">{STEPS.map(([t, d], i) => <div className="card" key={t}><span className="n">{i + 1}</span><h3>{S.t(`steps.${i}.t`)}</h3><p>{S.t(`steps.${i}.d`)}</p></div>)}</div>
    </div></section>
  ),
  trial: (alt, shots, S) => (
    <section className={`section${alt ? ' alt' : ''}`} id="trial"><div className="wrap">
      <h2 className="t">{S.t('trial.title')}</h2><p className="lead">{S.t('trial.lead')}</p>
      <div className="rules">{RULES.map(([t, d], i) => <div className="card" key={t}><span className="n">{i + 1}</span><h3>{S.t(`rules.${i}.t`)}</h3><p>{S.t(`rules.${i}.d`)}</p></div>)}</div>
      <div className="cta" style={{ marginTop: 32 }}>{S.t('trial.btn1') && <Link className="btn p" href={S.t('trial.btn1.url') || '/plans'}>{S.t('trial.btn1')}</Link>}{S.t('trial.btn2') && <Link className="btn" href={S.t('trial.btn2.url') || '/what-is-jini'}>{S.t('trial.btn2')}</Link>}</div>
    </div></section>
  ),
};
function Custom({ s, alt }) {
  return (<section className={`section${alt ? ' alt' : ''}`} id={`s-${s.id}`}><div className="wrap"><h2 className="t">{s.title}</h2>
    {String(s.body || '').split(/\n{2,}/).filter(Boolean).map((p, i) => <p key={i} className="lead" style={{ maxWidth: 820, margin: '0 0 18px' }}>{p}</p>)}
    {s.image && <img src={s.image} alt={s.imageAlt || ''} loading="lazy" style={{ maxWidth: '100%', borderRadius: 14, margin: '0 0 22px' }} />}
    {s.videoId && <iframe className="vid" loading="lazy" title={s.title} src={`https://www.youtube-nocookie.com/embed/${s.videoId}`} allowFullScreen style={{ maxWidth: 820, margin: '0 0 22px' }} />}
    {s.buttonText && s.buttonUrl && <div className="cta" style={{ marginTop: 24 }}><a className="btn p" href={s.buttonUrl}>{s.buttonText}</a></div>}</div></section>);
}
export const dynamic = 'force-dynamic'; // sections come from the admin panel, so render on request
export default async function Home() {
  const sections = (await getSections()).filter((x) => x.enabled);
  const S = await getSite(), dl = S.downloadFlags;
  const shots = site.screenshots.filter((s) => s.published);
  return (<>
    <section className="hero"><div className="wrap">
      <div>
        <span className="badge">{S.t('hero.badge')}</span>
        <h1>{S.t('hero.title')}</h1>
        <p>{S.t('hero.text')}</p>
        <DownloadButtons dl={dl} />
        {(S.t('hero.btn1') || S.t('hero.btn2')) && <div className="cta" style={{ marginTop: 18 }}>{S.t('hero.btn1') && <Link className="btn" href={S.t('hero.btn1.url') || '/'}>{S.t('hero.btn1')}</Link>}{S.t('hero.btn2') && <Link className="btn" href={S.t('hero.btn2.url') || '/'}>{S.t('hero.btn2')}</Link>}</div>}
        {S.t('hero.hint') && <p className="hint">{S.t('hero.hint')}</p>}
      </div>
      <HeroAvatar />
    </div></section>
    <div className="strip"><div className="wrap">{STRIP.map((_, i) => S.t(`strip.${i}`)).filter(Boolean).map((x, i) => <span key={i}>{x}</span>)}</div></div>
    {sections.map((x, i) => (x.type === 'custom' ? <Custom key={x.id} s={x} alt={i % 2 === 1} /> : BUILT[x.key] ? <Fragment key={x.id}>{BUILT[x.key](i % 2 === 1, shots, S)}</Fragment> : null))}
  </>);
}
