// Tiny in-memory stand-in for Upstash Redis REST, for LOCAL TESTING ONLY. Run: npm run mock:redis
const http = require('http'); const kv = new Map(), sets = new Map(), lists = new Map(), exp = new Map();
const alive = (k) => { const e = exp.get(k); if (e && e < Date.now()) { kv.delete(k); sets.delete(k); exp.delete(k); } };
function run(a) {
  const c = String(a[0]).toUpperCase(), k = a[1]; if (k) alive(k);
  switch (c) {
    case 'GET': return kv.has(k) ? kv.get(k) : null;
    case 'SET': { if (a.includes('NX') && kv.has(k)) return null; kv.set(k, String(a[2])); const i = a.indexOf('EX'); if (i > 0) exp.set(k, Date.now() + a[i + 1] * 1000); else exp.delete(k); return 'OK'; }
    case 'DEL': { let n = 0; for (const x of a.slice(1)) { if (kv.delete(x)) n++; if (sets.delete(x)) n++; if (lists.delete(x)) n++; } return n; }
    case 'GETDEL': { const v = kv.has(k) ? kv.get(k) : null; kv.delete(k); return v; }
    case 'INCR': { const v = Number(kv.get(k) || 0) + 1; kv.set(k, String(v)); return v; }
    case 'TTL': { if (!kv.has(k)) return -2; return exp.has(k) ? Math.max(0, Math.ceil((exp.get(k) - Date.now()) / 1000)) : -1; }
    case 'EXPIRE': exp.set(k, Date.now() + a[2] * 1000); return 1;
    case 'SADD': { const s = sets.get(k) || new Set(); let n = 0; for (const m of a.slice(2)) if (!s.has(m)) { s.add(m); n++; } sets.set(k, s); return n; }
    case 'SCARD': return (sets.get(k) || new Set()).size;
    case 'SMEMBERS': return [...(sets.get(k) || [])];
    case 'SREM': { const s = sets.get(k); return s && s.delete(a[2]) ? 1 : 0; }
    case 'MGET': return a.slice(1).map((x) => { alive(x); return kv.has(x) ? kv.get(x) : null; });
    case 'SISMEMBER': return (sets.get(k) || new Set()).has(a[2]) ? 1 : 0;
    case 'LPUSH': { const l = lists.get(k) || []; for (const v of a.slice(2)) l.unshift(String(v)); lists.set(k, l); return l.length; }
    case 'LTRIM': { const l = lists.get(k) || []; lists.set(k, l.slice(Number(a[2]), Number(a[3]) < 0 ? undefined : Number(a[3]) + 1)); return 'OK'; }
    case 'LRANGE': { const l = lists.get(k) || []; return l.slice(Number(a[2]), Number(a[3]) < 0 ? undefined : Number(a[3]) + 1); }
    case 'LLEN': return (lists.get(k) || []).length;
    case 'SCAN': { const re = new RegExp('^' + String(a[a.indexOf('MATCH') + 1]).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'); return ['0', [...kv.keys()].filter((x) => re.test(x))]; }
    default: throw new Error('unsupported ' + c);
  }
}
http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { r.setHeader('content-type', 'application/json'); try { r.end(JSON.stringify({ result: run(JSON.parse(b)) })); } catch (e) { r.statusCode = 400; r.end(JSON.stringify({ error: e.message })); } }); }).listen(process.env.PORT || 7799, () => console.log('mock redis on', process.env.PORT || 7799));
