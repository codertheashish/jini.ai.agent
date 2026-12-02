import Link from 'next/link';
import { Icon } from '@/components/Icons';
import { CAN_DO } from '@/lib/content';
import { getSite } from '@/lib/cmsContent';
import { WIJ_STEPS as STEPS } from '@/lib/cmsFields';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'What is Jini and how it works', description: 'What Jini is, how it works, and what it can do.' };
export default async function Page() {
  const S = await getSite();
  return (<>
    <section className="section" id="what"><div className="wrap"><h1 className="t" style={{ fontSize: 'clamp(2.2rem,5vw,3.4rem)' }}>{S.t('wij.title')}</h1>
      <p className="lead">{S.t('wij.lead')}</p></div></section>
    <section className="section alt" id="how"><div className="wrap"><h2 className="t">{S.t('wij.how.title')}</h2><p className="lead">{S.t('wij.how.lead')}</p>
      <ol className="steps6">{STEPS.map(([t, d], i) => <li className="card" key={t}><span className="n">{i + 1}</span><h3>{S.t(`wij.steps.${i}.t`)}</h3><p>{S.t(`wij.steps.${i}.d`)}</p></li>)}</ol></div></section>
    <section className="section" id="can-do"><div className="wrap"><h2 className="t">{S.t('wij.cando.title')}</h2><p className="lead">{S.t('wij.cando.lead')}</p>
      <div className="grid">{CAN_DO.map(([ic, t], i) => <div className="card" key={t}><div className="ic"><Icon n={ic} /></div><h3>{S.t(`cando.${i}.t`)}</h3><p>{S.t(`cando.${i}.d`)}</p></div>)}</div></div></section>
    <section className="section alt"><div className="wrap"><h2 className="t">{S.t('wij.free.title')}</h2><p className="lead" style={{ marginBottom: 20 }}>{S.t('wij.free.lead')}</p>
      {S.t('wij.free.btn') && <Link className="btn p" href={S.t('wij.free.btn.url') || '/plans'}>{S.t('wij.free.btn')}</Link>}</div></section></>);
}
