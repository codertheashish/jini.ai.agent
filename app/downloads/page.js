import site from '@/content/site.json';
export const metadata = { title: 'Downloads', description: 'Download status for Jini on Windows and macOS.' };
export default function Downloads() {
  return (<div className="wrap doc" style={{ maxWidth: 900 }}><h1>Downloads</h1><p>Download Jini Desktop for your system. You need to be signed in, and your 7-day free trial starts when you first activate it.</p>
    <div className="dl" style={{ marginTop: 32 }}>{[['Windows', site.downloads.windows], ['macOS', site.downloads.macos]].map(([n, u]) => (
      <div className="card" key={n}><h3>Jini for {n}</h3>{u ? <p style={{ margin: '12px 0' }}>Available now.</p> : <p className="soon" style={{ margin: '12px 0' }}>Installer being prepared</p>}
        {u ? <a className="btn p" href={u} rel="noopener noreferrer">Download for {n}</a> : <button className="btn" disabled>Installer being prepared</button>}</div>))}</div></div>);
}
