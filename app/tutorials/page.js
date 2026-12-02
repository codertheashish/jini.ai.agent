import { getSite } from '@/lib/cmsContent';
import { publicTutorials } from '@/lib/tutorials';
import TutorialGrid from '@/components/TutorialGrid';
export const metadata = { title: 'Tutorials', description: 'Video tutorials for Jini AI.' };
export const dynamic = 'force-dynamic';
export default async function Tutorials() {
  const S = await getSite(), { items: t, categories } = await publicTutorials(); // published tutorials only
  return (<div className="wrap doc" style={{ maxWidth: 900 }}><h1>{S.t('tut.title')}</h1><p>{S.t('tut.intro')}</p>
    <div style={{ marginTop: 32 }}>{t.length === 0 ? <div className="empty">{S.t('tut.empty')}</div> :
      <TutorialGrid items={t} categories={categories} />}</div></div>);
}
