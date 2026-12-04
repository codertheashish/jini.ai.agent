// Test helper: logs users in through the REAL email-code flow, reading the code from the mock mail server.
const MAIL = process.env.MOCKMAIL || 'http://127.0.0.1:7796';
const code = async (to) => { for (let i = 0; i < 20; i++) { const r = await fetch(`${MAIL}/__last?to=${encodeURIComponent(to)}`); if (r.ok) return (await r.json()).code; await new Promise((x) => setTimeout(x, 100)); } throw new Error('no email for ' + to); };
const post = (B, p, body) => fetch(B + '/api/auth/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(body) });
const cookieOf = (r) => (r.headers.get('set-cookie') || '').split(';')[0];
// Request a code for o.email, read it from the mock mailbox, verify it. Returns the session cookie ("jini_user=...").
// There is no separate sign-up any more: a new email simply gets its account when the code is verified, so signup and signin are the same call.
async function viaOtp(B, o) {
  const r = await post(B, 'signin', { email: o.email }), j = await r.json(); if (!r.ok || !j.otp) throw new Error('request failed: ' + JSON.stringify(j));
  const v = await post(B, 'verify-otp', { email: j.email, purpose: j.purpose, chal: j.chal, code: await code(j.email) }); if (!v.ok) throw new Error('verify failed: ' + (await v.text())); return cookieOf(v);
}
module.exports = { code, post, cookieOf, signup: viaOtp, signin: viaOtp };
