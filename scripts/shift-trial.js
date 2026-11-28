// LOCAL TEST HELPER: ages a trial inside the LOCAL MOCK Redis so you can see the 3/2/1-day notices and the expired screen.
//   node scripts/shift-trial.js you@example.com 5   -> pretend 5 days have passed (2 days left)
// Refuses to run unless UPSTASH_REDIS_REST_URL points at localhost, so it can never touch production data.
const [email, days = '8'] = process.argv.slice(2), url = process.env.UPSTASH_REDIS_REST_URL || '';
if (!email) { console.error('Usage: npm run trial:shift -- you@example.com 5'); process.exit(1); }
if (!/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) { console.error('Refusing: UPSTASH_REDIS_REST_URL must point to the LOCAL mock Redis (http://127.0.0.1:7799).'); process.exit(1); }
const cmd = (a) => fetch(url, { method: 'POST', body: JSON.stringify(a) }).then((r) => r.json()).then((j) => j.result), key = 'acct:' + email.toLowerCase();
(async () => {
  const raw = await cmd(['GET', key]); if (!raw) { console.error('No record for', email, '(activate a device first).'); process.exit(1); }
  const a = JSON.parse(raw); if (!a.start) { console.error('This account has no trial dates (no_trial).'); process.exit(1); }
  const d = Number(days) * 864e5; a.start -= d; a.expiry -= d; await cmd(['SET', key, JSON.stringify(a)]);
  console.log('Shifted', email, 'back by', days, 'days. Trial now ends:', new Date(a.expiry).toLocaleString());
})();
