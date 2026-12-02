// Sends transactional email through the Resend HTTP API (no extra dependency). Needs RESEND_API_KEY and EMAIL_FROM (e.g. "JINI AI <no-reply@yourdomain.com>").
// MAIL_API_BASE exists only so the local test suite can point at a mock mail server; it is honoured ONLY when MAIL_MODE=test, so a stray
// variable in production can never redirect sign-in codes anywhere else.
const env = (k) => process.env[k] || '';
export const mailConfigured = () => !!(env('RESEND_API_KEY') && env('EMAIL_FROM'));
export async function sendMail({ to, subject, text, html }) {
  if (!mailConfigured()) throw new Error('MAIL_NOT_CONFIGURED');
  let r; try { r = await fetch(((env('MAIL_MODE') === 'test' && env('MAIL_API_BASE')) || 'https://api.resend.com') + '/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + env('RESEND_API_KEY'), 'Content-Type': 'application/json' }, body: JSON.stringify({ from: env('EMAIL_FROM'), to: [to], subject, text, html }), signal: AbortSignal.timeout(10000), cache: 'no-store' }); } catch { throw new Error('MAIL_FAILED'); }
  if (!r.ok) throw new Error('MAIL_FAILED');
}
