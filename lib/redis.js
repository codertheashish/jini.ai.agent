const url = () => process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const tok = () => process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
export const dbReady = () => !!(url() && tok());
export async function cmd(args) {
  const r = await fetch(url(), { method: 'POST', headers: { Authorization: `Bearer ${tok()}` }, body: JSON.stringify(args), cache: 'no-store' });
  if (!r.ok) throw new Error('db'); const j = await r.json(); if (j.error) throw new Error(j.error); return j.result;
}
