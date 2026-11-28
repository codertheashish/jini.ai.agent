'use client';
import Link from 'next/link';
import { useUser } from '@/lib/useUser';
import { CREATOR } from '@/lib/content';
// No payment is processed on this site. With a payment link configured (content/site.json) the button opens it;
// otherwise the user emails a request with their account email and the owner activates the subscription in the admin panel.
export default function SubscribeButton({ plan, payUrl }) {
  const u = useUser();
  if (u === undefined) return <button className="btn p" disabled>Subscribe</button>;
  if (!u) return <Link className="btn p" href="/login?next=/plans">Sign in to subscribe</Link>;
  if (payUrl) return <a className="btn p" href={payUrl} rel="noopener noreferrer">Subscribe</a>;
  const mail = `mailto:${CREATOR.email}?subject=${encodeURIComponent('JINI ' + plan + ' subscription')}&body=${encodeURIComponent('Please activate the ' + plan + ' for my JINI account: ' + u.email)}`;
  return <><a className="btn p" href={mail}>Request this plan</a><p className="note" style={{ marginTop: 10 }}>We reply by email and activate your account.</p></>;
}
