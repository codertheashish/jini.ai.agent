import site from '@/content/site.json';
import { CREATOR } from '@/lib/content';
export const metadata = { title: 'Business and support details', description: 'Who operates JINI AI and how to reach support.' };
export default function Business() {
  const b = site.business || {};
  const rows = [['Brand', 'JINI AI'], ['Operated by', CREATOR.name], ['Registered business name', b.legalName], ['Business address', b.address], ['Phone', b.phone], ['GST number', b.gstin], ['Support email', CREATOR.email], ['Support hours', b.supportHours], ['Website', 'https://jini-ai-agent.vercel.app'], ['GitHub', CREATOR.github], ['LinkedIn', CREATOR.linkedin], ['Instagram', CREATOR.instagram], ['YouTube', CREATOR.youtube]].filter(([, v]) => v);
  return (<div className="wrap doc"><h1>Business and support details</h1><p>Who operates JINI AI and how to reach us.</p>
    <div className="card" style={{ marginTop: 28 }}>{rows.map(([k, v]) => <div key={k} className="brow"><small>{k}</small><span>{v.startsWith('http') ? <a href={v} rel="noopener noreferrer">{v}</a> : v.includes('@') ? <a href={`mailto:${v}`}>{v}</a> : v}</span></div>)}</div></div>);
}
