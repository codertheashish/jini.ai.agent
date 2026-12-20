// Test helper: gets a signed-in session through the REAL sign-up + password sign-in endpoints (no email, no codes).
// signin/signup(B, { email, name?, password? }) -> the session cookie ("jini_user=...").
const post = (B, p, body, ip) => fetch(B + '/api/auth/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B, 'x-forwarded-for': ip || '198.51.100.' + (1 + Math.floor(Math.random() * 250)) }, body: JSON.stringify(body) });
const cookieOf = (r) => (r.headers.get('set-cookie') || '').split(';')[0];
const PW = 'Test@1234!';
const nameOf = (e) => { const n = String(e).split('@')[0].replace(/[^A-Za-z]+/g, ' ').trim(); return n.length >= 2 ? n.slice(0, 40) : 'Test User'; };
async function signin(B, o) {
  const email = o.email, password = !o.password || o.password === 'password123' ? PW : o.password; // older tests pass a weak placeholder: use a password that meets the real sign-up rule
  const r = await post(B, 'register', { name: (o.name || nameOf(email)).replace(/[0-9]+/g, 'x'), email, password }); // 201 = new account, 409 = it already exists: both are fine
  if (r.status !== 201 && r.status !== 409) throw new Error('register failed: ' + r.status + ' ' + (await r.text()));
  const l = await post(B, 'password-login', { email, password }); if (!l.ok) throw new Error('login failed: ' + l.status + ' ' + (await l.text()));
  return cookieOf(l);
}
module.exports = { post, cookieOf, signup: signin, signin, PW };
