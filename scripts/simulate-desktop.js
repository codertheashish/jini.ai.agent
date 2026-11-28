// LOCAL TEST HELPER: behaves like the first steps of Jini Desktop (no desktop code involved).
//   node scripts/simulate-desktop.js start [pcName]   -> registers a pretend PC, prints the pairing code
//   node scripts/simulate-desktop.js status <token>   -> asks the server for the trial status
const crypto = require('crypto'), BASE = process.env.BASE || 'http://localhost:3333', [cmd = 'start', arg = 'my-test-pc'] = process.argv.slice(2);
const hash = crypto.createHash('sha256').update('jini-device-v1:' + arg).digest('hex');
(async () => {
  if (cmd === 'start') {
    const r = await fetch(BASE + '/api/device/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ deviceHash: hash }) }), j = await r.json();
    if (!r.ok) { console.error('Failed', r.status, j); process.exit(1); }
    console.log('Pairing code :', j.code, '(valid 10 minutes)\nOpen         :', j.activateUrl, '\nDevice token :', j.deviceToken);
    console.log('\nNext: sign in on the website, enter the code, then check status with:\n  npm run desktop:sim -- status "' + j.deviceToken + '"');
  } else { const r = await fetch(BASE + '/api/device/status', { headers: { Authorization: 'Bearer ' + arg } }); console.log(r.status, JSON.stringify(await r.json(), null, 2)); }
})();
