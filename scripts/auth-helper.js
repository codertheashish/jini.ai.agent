// Test helper: signs users up / in through the REAL OTP flow, reading the code from the mock mail server.
const MAIL = process.env.MOCKMAIL || 'http://127.0.0.1:7796';
const code = async (to) => { for (let i = 0; i < 20; i++) { const r = await fetch(`${MAIL}/__last?to=${encodeURIComponent(to)}`); if (r.ok) return (await r.json()).code; await new Promise((x) => setTimeout(x, 100)); } throw new Error('no email for ' + to); };
const post = (B, p, body) => fetch(B + '/api/auth/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(body) });
const cookieOf = (r) => (r.headers.get('set-cookie') || '').split(';')[0];
// returns the session cookie ("jini_user=...")
async function viaOtp(B, step, body) {
  const r = await post(B, step, body), j = await r.json(); if (!r.ok || !j.otp) throw new Error(step + ' failed: ' + JSON.stringify(j));
  const v = await post(B, 'verify-otp', { email: j.email, purpose: j.purpose, chal: j.chal, code: await code(j.email) }); if (!v.ok) throw new Error('verify failed: ' + (await v.text())); return cookieOf(v);
}
module.exports = { code, post, cookieOf, signup: (B, o) => viaOtp(B, 'signup', o), signin: (B, o) => viaOtp(B, 'signin', o) };
