// iCount payment notification (IPN) for a pass purchase.
// Called by iCount, not the app — deployed with verify_jwt = false.
// URL: /functions/v1/icount-ipn?order=<pass_orders.id>&s=<ipn_secret>
//
// iCount does not sign IPNs, so nothing in the body is trusted on its own:
//   1. the per-order secret in the URL must match,
//   2. sum and currency must match the order,
//   3. the issued document must exist in iCount (doc/info).
// Only then is the pass granted (fulfill_pass_order is idempotent, so retries are safe).
import { icount } from '../_shared/icount.ts';
import { adminClient } from '../_shared/auth.ts';

const ok = () => new Response('OK', { status: 200 });
const reject = (why: string, status = 400) => {
  console.warn('ipn rejected:', why);
  return new Response(why, { status });
};

// deno-lint-ignore no-explicit-any
async function readBody(req: Request): Promise<Record<string, any>> {
  const type = req.headers.get('content-type') ?? '';
  const text = await req.text();
  if (type.includes('json')) {
    try { return JSON.parse(text); } catch { return {}; }
  }
  // form-encoded (default for IPN POSTs); fall back to JSON if it parses
  try { return JSON.parse(text); } catch { /* not JSON */ }
  return Object.fromEntries(new URLSearchParams(text));
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reject('method_not_allowed', 405);

  const url = new URL(req.url);
  const orderId = url.searchParams.get('order') ?? '';
  const secret = url.searchParams.get('s') ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !secret) return reject('bad_url');

  const admin = adminClient();
  const { data: order } = await admin
    .from('pass_orders')
    .select('id, client_id, amount, status, ipn_secret')
    .eq('id', orderId)
    .single();
  if (!order || order.ipn_secret !== secret) return reject('unknown_order', 404);
  if (order.status === 'paid') return ok(); // retry of a handled notification

  const body = await readBody(req);
  const sum = Number(body.sum);
  const currency = String(body.currency_code ?? 'ILS').toUpperCase();
  const doctype = String(body.doctype ?? '');
  const docnum = Number(body.docnum);

  const fail = async (why: string) => {
    await admin.from('pass_orders').update({ failure_reason: why }).eq('id', order.id);
    return reject(why);
  };

  if (currency !== 'ILS') return fail(`currency ${currency}`);
  if (!Number.isFinite(sum) || Math.abs(sum - Number(order.amount)) > 0.01) {
    return fail(`sum ${body.sum} != ${order.amount}`);
  }
  if (!doctype || !docnum) return fail('missing document');

  try {
    await icount('doc', 'info', { doctype, docnum });
  } catch (e) {
    console.error(e);
    return fail(`document ${doctype} ${docnum} not found`);
  }

  const { error } = await admin.rpc('fulfill_pass_order', {
    p_order_id: order.id,
    p_provider_ref: String(body.confirmation_code ?? '') || null,
  });
  if (error) {
    console.error('fulfill failed', error);
    return reject('fulfill_failed', 500); // iCount retries
  }

  // Receipt link for Pass History, and the client ↔ iCount link
  let docUrl: string | null = null;
  try {
    const r = await icount('doc', 'get_doc_url', { doctype, docnum });
    docUrl = r.doc_url ?? null;
  } catch (e) { console.error('get_doc_url failed', e); }
  await admin.from('pass_orders')
    .update({ icount_doctype: doctype, icount_docnum: docnum, icount_doc_url: docUrl })
    .eq('id', order.id);

  const customerId = Number(body.customer_id);
  if (order.client_id && customerId) {
    await admin.from('profiles').update({ icount_client_id: customerId })
      .eq('id', order.client_id).is('icount_client_id', null);
  }

  // The payment page normally emails the document itself. If the Simulator
  // test shows it doesn't, set ICOUNT_EMAIL_RECEIPT=true.
  if (Deno.env.get('ICOUNT_EMAIL_RECEIPT') === 'true') {
    try {
      await icount('doc', 'email', { doctype, docnum, email_to_client: true });
    } catch (e) { console.error('doc/email failed', e); }
  }

  return ok();
});
