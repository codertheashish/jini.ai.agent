import { getSite } from '@/lib/cmsContent';
import { DownloadOne } from '@/components/Downloads';
export const metadata = { title: 'Downloads', description: 'Download status for Jini on Windows and macOS.' };
export const dynamic = 'force-dynamic';
export default async function Downloads({ searchParams }) {
  const S = await getSite(), dl = S.downloads, q = (await searchParams) || {};
  return (<div className="wrap doc" style={{ maxWidth: 900 }}><h1>{S.t('dlp.title')}</h1><p>{S.t('dlp.intro')}</p>
    <div className="dl" style={{ marginTop: 32 }}>{[['Windows', dl.windows], ['macOS', dl.macos]].map(([n, u]) => (
      <div className="card" key={n}><h3>Jini for {n}</h3>{u ? <p style={{ margin: '12px 0' }}>Available now.</p> : <p className="soon" style={{ margin: '12px 0' }}>Installer being prepared</p>}
        {u ? <DownloadOne n={n} auto={q.choose === n.toLowerCase()} reason={q.reason || ''} /> : <button className="btn" disabled>Installer being prepared</button>}</div>))}</div></div>);
}
