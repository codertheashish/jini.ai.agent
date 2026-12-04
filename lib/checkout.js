// Browser-side Razorpay Standard Checkout, shared by the Plans page and the download plan picker.
// It only asks the SERVER to create the order and to verify the payment; the browser never decides what was bought or whether it succeeded.
export function loadCheckout() {
  return new Promise((res, rej) => {
    if (window.Razorpay) return res();
    const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = res; s.onerror = () => rej(new Error('Could not load the payment window. Check your connection.')); document.body.appendChild(s);
  });
}
// -> { ok: true } | { ok: false, error?, dismissed? }
export async function runCheckout(plan) {
  let j; try { const r = await fetch('/api/pay/create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan }) }); j = await r.json().catch(() => ({})); if (!r.ok) return { ok: false, error: j.error || 'Could not start the payment.' }; } catch { return { ok: false, error: 'Could not reach the server. Please try again.' }; }
  try { await loadCheckout(); } catch (e) { return { ok: false, error: e.message }; }
  return new Promise((resolve) => {
    let failure = '';
    const o = { key: j.keyId, name: j.name, description: j.description, prefill: j.prefill, theme: { color: '#9b5cff' }, modal: { ondismiss: () => resolve({ ok: false, dismissed: true, error: failure }) },
      handler: async (resp) => { try { const v = await fetch('/api/pay/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(resp) }), vj = await v.json().catch(() => ({})); resolve(v.ok ? { ok: true } : { ok: false, error: vj.error || 'Could not confirm the payment.' }); } catch { resolve({ ok: false, error: 'Could not confirm the payment. If you were charged, your plan activates automatically within a few minutes.' }); } } };
    if (j.kind === 'order') o.order_id = j.orderId; else o.subscription_id = j.subscriptionId;
    const rp = new window.Razorpay(o); rp.on('payment.failed', (x) => { failure = x?.error?.description || 'The payment failed. You have not been charged.'; }); rp.open();
  });
}
