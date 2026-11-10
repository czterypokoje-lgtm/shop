/**
 * Reports a paid order to GA4 from the server.
 *
 * /bedankt reports the sale in the browser, so a customer who pays and never
 * comes back from the bank disappears from the figures. The Mollie webhook
 * always arrives, and sends the same transaction id so GA4 can count it once.
 *
 * Only for visitors who accepted statistics: without that consent there is no
 * _ga cookie, no client id reaches the order, and nothing is sent. No name,
 * e-mail, address or kenteken goes to Google here.
 */
const MEASUREMENT_ID = 'G-C4WR7TYCTV';
const ENDPOINT = 'https://www.google-analytics.com/mp/collect';

export async function reportPurchase(sale: {
  clientId: unknown;
  orderNumber: string;
  value: number;
  shipping: number;
  items: { item_id: string; item_name: string; price: number; quantity: number }[];
}): Promise<void> {
  const secret = process.env.GA4_API_SECRET;
  if (!secret || typeof sale.clientId !== 'string') return;

  try {
    const res = await fetch(`${ENDPOINT}?measurement_id=${MEASUREMENT_ID}&api_secret=${encodeURIComponent(secret)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: sale.clientId,
        events: [{
          name: 'purchase',
          params: {
            transaction_id: sale.orderNumber,
            currency: 'EUR',
            value: sale.value,
            shipping: sale.shipping,
            items: sale.items,
          },
        }],
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error('[ga4] purchase not accepted', res.status);
  } catch (error) {
    // Reporting must never fail the webhook: the payment is already recorded.
    console.error('[ga4] purchase report failed', error);
  }
}
