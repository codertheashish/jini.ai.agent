import { getSite } from '@/lib/cmsContent';
export const metadata = { title: 'Downloads', description: 'Download status for Jini on Windows and macOS.' };
export const dynamic = 'force-dynamic';
export default async function Downloads() {
  const S = await getSite(), dl = S.downloads;
  return (<div className="wrap doc" style={{ maxWidth: 900 }}><h1>{S.t('dlp.title')}</h1><p>{S.t('dlp.intro')}</p>
    <div className="dl" style={{ marginTop: 32 }}>{[['Windows', dl.windows], ['macOS', dl.macos]].map(([n, u]) => (
      <div className="card" key={n}><h3>Jini for {n}</h3>{u ? <p style={{ margin: '12px 0' }}>Available now.</p> : <p className="soon" style={{ margin: '12px 0' }}>Installer being prepared</p>}
        {u ? <a className="btn p" href={`/api/download/${n.toLowerCase()}`}>Download for {n}</a> : <button className="btn" disabled>Installer being prepared</button>}</div>))}</div></div>);
}
