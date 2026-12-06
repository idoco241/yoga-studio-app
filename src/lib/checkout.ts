// Online purchase of a pass, through the studio's iCount payment page.
//
//   1. `create-checkout` (Edge Function) creates a pending `pass_orders` row,
//      reading the price server-side, and returns iCount's payment page URL.
//   2. The app opens that URL in a WebView (app/checkout/[orderId].tsx).
//   3. iCount's IPN calls `icount-ipn`, which verifies the payment and runs
//      `fulfill_pass_order` — that grants the pass. The app only polls the order.
import { supabase } from './supabase';

/**
 * Whether online purchase is live. While false the Passes tab shows the
 * catalog as a price list with "pay at the studio" instructions and no Buy
 * button (a Buy button that can't buy gets rejected in store review).
 * Turn on once the flow has passed testing with the iCount Simulator.
 */
export const CHECKOUT_AVAILABLE = false;

/** Where iCount sends the buyer after paying; the WebView stops there. */
export const CHECKOUT_RETURN_URL = 'https://rsyoga.expo.app/checkout/done.html';

/** What the app fills in on the payment page (the client still types their ID). */
export type CheckoutPrefill = { firstName: string; lastName: string; email: string };

export type CheckoutResult =
  | { ok: true; orderId: string; paymentUrl: string; prefill: CheckoutPrefill }
  | { ok: false; error: string };

export async function startCheckout(productId: string): Promise<CheckoutResult> {
  const { data, error } = await supabase.functions.invoke('create-checkout', { body: { productId } });
  if (error || !data?.saleUrl) {
    return { ok: false, error: data?.error ?? error?.message ?? 'payment_unavailable' };
  }
  return {
    ok: true,
    orderId: data.orderId,
    paymentUrl: data.saleUrl,
    prefill: data.prefill ?? { firstName: '', lastName: '', email: '' },
  };
}

export type OrderStatus = 'pending' | 'paid' | 'failed';

export async function getOrderStatus(orderId: string): Promise<OrderStatus | null> {
  const { data } = await supabase.from('pass_orders').select('status').eq('id', orderId).single();
  return (data?.status as OrderStatus) ?? null;
}
