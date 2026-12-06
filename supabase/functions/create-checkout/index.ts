// Starts an online pass purchase.
// POST { productId } with the user's JWT → { orderId, saleUrl }
//
// 1. Reads the price from pass_products (never from the app).
// 2. Creates a pending pass_orders row.
// 3. Links the user to an iCount client card (custom_client_id = profile id).
// 4. Opens a sale on the studio's iCount payment page; the IPN URL carries the
//    order id and its per-order secret, which icount-ipn checks.
import { icount } from '../_shared/icount.ts';
import { adminClient, corsHeaders, getCaller, json } from '../_shared/auth.ts';

const SITE = Deno.env.get('PUBLIC_SITE_URL') ?? 'https://rsyoga.expo.app';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const admin = adminClient();
  const caller = await getCaller(req, admin);
  if (!caller) return json({ error: 'not_authenticated' }, 401);

  const paypageId = Number(Deno.env.get('ICOUNT_PAYPAGE_ID'));
  if (!paypageId) return json({ error: 'not_configured' }, 503);

  const { productId } = await req.json().catch(() => ({}));
  if (typeof productId !== 'string') return json({ error: 'missing_product' }, 400);

  const { data: product } = await admin
    .from('pass_products').select('id, name_he, name_en, price, active').eq('id', productId).single();
  if (!product || !product.active) return json({ error: 'product_not_found' }, 404);

  const { data: profile } = await admin
    .from('profiles').select('display_name, preferred_language, icount_client_id').eq('id', caller.id).single();
  const name = profile?.display_name?.trim() || caller.email || 'Client';
  const lang = profile?.preferred_language === 'en' ? 'en' : 'he';

  const { data: order, error: orderErr } = await admin
    .from('pass_orders')
    .insert({ client_id: caller.id, product_id: product.id, amount: product.price, provider: 'icount' })
    .select('id, ipn_secret')
    .single();
  if (orderErr || !order) return json({ error: 'order_failed' }, 500);

  try {
    // Client card in iCount, keyed by our profile id (created on first purchase).
    try {
      const c = await icount('client', 'create_or_update', {
        ...(profile?.icount_client_id ? { client_id: profile.icount_client_id } : {}),
        custom_client_id: caller.id,
        client_name: name,
        email: caller.email ?? undefined,
      });
      const clientId = Number(c.client_id);
      if (clientId && clientId !== profile?.icount_client_id) {
        await admin.from('profiles').update({ icount_client_id: clientId }).eq('id', caller.id);
      }
    } catch (e) {
      // Not fatal: the payment page still matches the client by email.
      console.error('client link failed', e);
    }

    const base = `${SITE}/checkout/done.html?order=${order.id}`;
    const ipnUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/icount-ipn?order=${order.id}&s=${order.ipn_secret}`;
    const sale = await icount('paypage', 'generate_sale', {
      paypage_id: paypageId,
      currency_code: 'ILS',
      items: [{
        description: lang === 'en' ? product.name_en : product.name_he,
        description_he: product.name_he,
        description_en: product.name_en,
        unitprice_incl: Number(product.price),
        quantity: 1,
      }],
      client_name: name,
      email: caller.email ?? undefined,
      page_lang: lang,
      success_url: `${base}&result=success`,
      failure_url: `${base}&result=failure`,
      cancel_url: `${base}&result=cancel`,
      ipn_url: ipnUrl,
    });

    await admin.from('pass_orders').update({ sale_url: sale.sale_url, provider_ref: sale.sale_uniqid }).eq('id', order.id);
    return json({ orderId: order.id, saleUrl: sale.sale_url });
  } catch (e) {
    console.error('generate_sale failed', e);
    await admin.from('pass_orders')
      .update({ status: 'failed', failure_reason: String((e as Error).message).slice(0, 300) })
      .eq('id', order.id);
    return json({ error: 'payment_unavailable' }, 502);
  }
});
