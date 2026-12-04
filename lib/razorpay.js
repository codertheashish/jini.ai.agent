import crypto from 'crypto';
// Razorpay REST client + signature verification. SERVER ONLY: secrets are read from environment variables and never sent to the browser.
// Values pasted into Vercel often carry a trailing newline, spaces or surrounding quotes, which makes Razorpay answer "Authentication failed". Clean them.
const clean = (v) => String(v || '').replace(/[\r\n]/g, '').trim().replace(/^(["'])(.*)\1$/, '$2').trim();
const env = (k) => clean(process.env[k]);
export const keyHygiene = () => ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'].filter((k) => process.env[k] && clean(process.env[k]) !== process.env[k]); // names only, never values
export const maskedKeyId = () => { const i = env('RAZORPAY_KEY_ID'); return i ? i.slice(0, 9) + '…' + i.slice(-4) : ''; };
export const rzpMode = () => (env('RAZORPAY_MODE') === 'live' ? 'live' : 'test');
export const keysConfigured = () => !!(env('RAZORPAY_KEY_ID') && env('RAZORPAY_KEY_SECRET'));
// A live key must never run in test mode (or the reverse): refuse instead of guessing.
export const keyModeOk = () => { const id = env('RAZORPAY_KEY_ID'); return !id || id.startsWith(rzpMode() === 'live' ? 'rzp_live_' : 'rzp_test_'); };
export const publicKeyId = () => env('RAZORPAY_KEY_ID'); // the key id is publishable; the secret never leaves the server
// The API address can only be overridden outside live mode (used by local tests with a mock server).
const base = () => (rzpMode() !== 'live' && env('RAZORPAY_API_BASE')) || 'https://api.razorpay.com/v1';
// code: RZP_CONFIG (keys missing / wrong mode) | RZP_AUTH (Razorpay rejected the keys) | RZP_NET (unreachable) | RZP_REQUEST (Razorpay refused the request) | '' (our own rule)
export class RzpError extends Error { constructor(m, status = 400, code = '', detail = '') { super(m); this.status = status; this.code = code; this.detail = detail; } }
const hmac = (d, s) => crypto.createHmac('sha256', s).update(d).digest('hex');
const eq = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y); };
// Standard Checkout, one-time order:  HMAC_SHA256(order_id + "|" + payment_id, key_secret)
export const verifyOrderSig = (orderId, paymentId, sig) => !!env('RAZORPAY_KEY_SECRET') && !!orderId && !!paymentId && eq(hmac(orderId + '|' + paymentId, env('RAZORPAY_KEY_SECRET')), sig);
// Standard Checkout, subscription:    HMAC_SHA256(payment_id + "|" + subscription_id, key_secret)
export const verifySubscriptionSig = (subId, paymentId, sig) => !!env('RAZORPAY_KEY_SECRET') && !!subId && !!paymentId && eq(hmac(paymentId + '|' + subId, env('RAZORPAY_KEY_SECRET')), sig);
// Webhook: HMAC_SHA256(raw request body, webhook_secret) from the X-Razorpay-Signature header
export const verifyWebhookSig = (raw, sig) => !!env('RAZORPAY_WEBHOOK_SECRET') && eq(hmac(raw, env('RAZORPAY_WEBHOOK_SECRET')), sig);
async function call(method, path, body) {
  if (!keysConfigured()) throw new RzpError('Razorpay keys are not configured.', 503, 'RZP_CONFIG');
  if (!keyModeOk()) throw new RzpError('The Razorpay key type does not match RAZORPAY_MODE.', 503, 'RZP_CONFIG');
  let r; try { r = await fetch(base() + path, { method, headers: { Authorization: 'Basic ' + Buffer.from(env('RAZORPAY_KEY_ID') + ':' + env('RAZORPAY_KEY_SECRET')).toString('base64'), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000), cache: 'no-store' }); } catch { throw new RzpError('Could not reach Razorpay.', 502, 'RZP_NET'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) { const d = String(j?.error?.description || 'Razorpay request failed.').slice(0, 300); throw new RzpError(d, r.status >= 500 ? 502 : r.status === 401 ? 503 : 400, r.status === 401 ? 'RZP_AUTH' : 'RZP_REQUEST', d); } return j;
}
export const checkConnection = () => call('GET', '/plans?count=1'); // read-only: proves the key pair works without creating or charging anything
export const createOrder = (o) => call('POST', '/orders', o);
export const createPlan = (o) => call('POST', '/plans', o);
export const createSubscription = (o) => call('POST', '/subscriptions', o);
export const fetchSubscription = (id) => call('GET', '/subscriptions/' + encodeURIComponent(id));
export const fetchPayment = (id) => call('GET', '/payments/' + encodeURIComponent(id));
export const capturePayment = (id, amount, currency) => call('POST', `/payments/${encodeURIComponent(id)}/capture`, { amount, currency });
export const refundPayment = (id, body) => call('POST', `/payments/${encodeURIComponent(id)}/refund`, body);
export const cancelSubscription = (id, atCycleEnd) => call('POST', `/subscriptions/${encodeURIComponent(id)}/cancel`, { cancel_at_cycle_end: atCycleEnd ? 1 : 0 });
