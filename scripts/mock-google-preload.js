// TEST ONLY. Preloaded into the test server (NODE_OPTIONS="--require scripts/mock-google-preload.js") so the REAL, unmodified Google
// sign-in route can be exercised without Google. It answers only Google's token + userinfo endpoints; everything else goes through untouched.
// The OAuth "code" encodes the fake Google account: "ok|email", "unverified|email" or "bad".
const real = globalThis.fetch, json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url && url.url ? url.url : url);
  if (u === 'https://oauth2.googleapis.com/token') { const code = new URLSearchParams(String(opts.body)).get('code') || ''; return code.startsWith('bad') ? json({ error: 'invalid_grant' }, 400) : json({ access_token: 'tok:' + code }); }
  if (u === 'https://openidconnect.googleapis.com/v1/userinfo') { const [kind, email] = String((opts.headers || {}).Authorization || '').replace('Bearer tok:', '').split('|'); return json({ email, email_verified: kind === 'ok', name: 'Google User' }); }
  return real(url, opts);
};
