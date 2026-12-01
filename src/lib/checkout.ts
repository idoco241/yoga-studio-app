// Online purchase of a pass.
//
// PLACEHOLDER — the payment provider is not chosen yet and this is the last part
// of the app to be built. The intended flow:
//   1. An Edge Function creates a `pass_orders` row (price read server-side) and
//      returns the processor's hosted payment page URL.
//   2. The app opens that URL in a WebView.
//   3. The processor's IPN calls another Edge Function, which runs
//      `fulfill_pass_order` — that grants the pass. The app only polls the order.
// Until then every pass is added by the owner from Manage → Clients.

/**
 * Whether online purchase is live. While false the Passes tab shows the
 * catalog as a price list with "pay at the studio" instructions and no Buy
 * button (a Buy button that can't buy gets rejected in store review).
 * Flip to true when the provider integration ships.
 */
export const CHECKOUT_AVAILABLE = false;

export type CheckoutResult =
  | { available: false }
  | { available: true; orderId: string; paymentUrl: string };

export async function startCheckout(_productId: string): Promise<CheckoutResult> {
  return { available: false };
}
