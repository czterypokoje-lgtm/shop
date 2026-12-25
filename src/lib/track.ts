'use client';

import { PROD_HOSTNAMES, googleTag, readConsent } from '@/lib/consent';
import { withBase } from '@/lib/base';

/**
 * One way to report what a visitor does: GA4 (through gtag, which only exists
 * after consent, see lib/consent.ts) and Microsoft Clarity (event + tag, so a recording
 * can be found by what happened in it). Nothing leaves a dev or demo host.
 *
 * GA4 e-commerce names on purpose (view_item, add_to_cart, begin_checkout …):
 * GA4 builds its purchase funnel and Google Ads its shopping reports from them.
 */
export type TrackItem = {
  item_id: string;
  item_name: string;
  item_brand?: string;
  item_category?: string;
  price?: number | null;
  quantity?: number;
  item_variant?: string;
};

type Params = Record<string, unknown> & { items?: TrackItem[]; value?: number; currency?: string };

// localStorage.as24_track_debug = '1' prints every event to the console on any host, and sends nothing.
const debug = () => { try { return localStorage.getItem('as24_track_debug') === '1'; } catch { return false; } };

export function track(event: string, params: Params = {}): void {
  if (typeof window === 'undefined') return;
  const body = params.items ? { currency: 'EUR', ...params } : params;
  if (debug()) { console.info('[track]', event, body); return; }
  if (!PROD_HOSTNAMES.includes(window.location.hostname)) return;
  googleTag()?.('event', event, body);
  window.clarity?.('event', event);
  trackMeta(event, body);
}

/** GA4 event name → Meta standard event. Anything not listed is not sent to Meta. */
const META_EVENTS: Record<string, string> = {
  view_item: 'ViewContent',
  search: 'Search',
  add_to_cart: 'AddToCart',
  begin_checkout: 'InitiateCheckout',
  add_payment_info: 'AddPaymentInfo',
  purchase: 'Purchase',
  generate_lead: 'Lead',
  click_to_whatsapp: 'Contact',
  click_to_call: 'Contact',
};

const VEHICLE_CHECK_EVENTS = new Set(['kenteken_search', 'fitment_check', 'car_finder']);

/**
 * The same event to the Meta pixel, in Meta's own schema. window.fbq only
 * exists after marketing consent (lib/consent.ts), so without consent this is
 * a no-op. A purchase carries the order number as eventID, so a later
 * server-side (Conversions API) report of the same order is not counted twice.
 */
function trackMeta(event: string, body: Params): void {
  if (!window.fbq) return;
  // Someone who looked up their own car is the closest thing Meta can get to "has this problem now":
  // one custom event, so a retargeting audience can be built from it.
  if (VEHICLE_CHECK_EVENTS.has(event)) { window.fbq('trackCustom', 'VehicleCheck', { source: event }); return; }
  const name = META_EVENTS[event];
  if (!name) return;

  const data: Record<string, unknown> = {};
  if (body.items?.length) {
    data.content_type = 'product';
    data.content_ids = body.items.map((i) => i.item_id);
    data.contents = body.items.map((i) => ({ id: i.item_id, quantity: i.quantity ?? 1 }));
    data.num_items = body.items.reduce((n, i) => n + (i.quantity ?? 1), 0);
    const value = body.value ?? body.items.reduce((sum, i) => sum + (i.price ?? 0) * (i.quantity ?? 1), 0);
    if (value > 0) { data.value = value; data.currency = 'EUR'; }
  }
  if (typeof body.search_term === 'string') data.search_string = body.search_term;

  const orderId = typeof body.transaction_id === 'string' ? body.transaction_id : undefined;
  if (orderId) window.fbq('track', name, data, { eventID: orderId });
  else window.fbq('track', name, data);
}

/**
 * A Google Ads conversion (e.g. Purchase). Separate from track() above: Ads
 * conversions use send_to + a conversion label, not the GA4 event schema.
 */
export function trackAdsConversion(sendTo: string, value: number, transactionId: string): void {
  if (typeof window === 'undefined') return;
  if (debug()) { console.info('[track] ads-conversion', sendTo, value, transactionId); return; }
  if (!PROD_HOSTNAMES.includes(window.location.hostname)) return;
  googleTag()?.('event', 'conversion', {
    send_to: sendTo,
    value,
    currency: 'EUR',
    transaction_id: transactionId,
  });
  // The same sale for Microsoft Advertising (Bing); without marketing consent its tag never loads.
  (window.uetq ||= []).push('event', 'purchase', { revenue_value: value, currency: 'EUR', transaction_id: transactionId });
}

/**
 * The same sale to Meta once more, from our own server (Conversions API), for
 * the browsers where an ad blocker stopped the pixel above. Meta counts the
 * pair once: both carry the order number as event id.
 *
 * Only after marketing consent, like the pixel; the server checks the consent
 * cookie again and builds the event from the order row, so nothing personal is
 * sent from here. `token` is the &mt= value of Mollie's redirect: without it
 * (an old link, a shared order number) nothing is reported.
 */
export function reportMetaPurchase(orderNumber: string, token: string | undefined): void {
  if (typeof window === 'undefined' || !token) return;
  if (debug()) { console.info('[track] meta-server purchase', orderNumber); return; }
  if (!PROD_HOSTNAMES.includes(window.location.hostname) || !readConsent()?.marketing) return;
  void fetch(withBase('/api/meta/purchase'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ order: orderNumber, mt: token }),
    // Survives the visitor closing the tab right after paying.
    keepalive: true,
  }).catch(() => {});
}

/** Ads conversion actions "Klik op telefoon" and "Klik op WhatsApp", shared with the service site. */
const ADS_CONTACT_SEND_TO = {
  call: 'AW-18511036958/Zy2-CL3l0p0dEJ6E4PpE',
  whatsapp: 'AW-18511036958/4vk8CJ_PzZ0dEJ6E4PpE',
} as const;

/** A tap on a phone or WhatsApp link, to Google Ads. No value: a tap is not a sale. */
export function trackAdsContact(kind: keyof typeof ADS_CONTACT_SEND_TO): void {
  if (typeof window === 'undefined') return;
  const sendTo = ADS_CONTACT_SEND_TO[kind];
  if (debug()) { console.info('[track] ads-contact', kind, sendTo); return; }
  if (!PROD_HOSTNAMES.includes(window.location.hostname)) return;
  googleTag()?.('event', 'conversion', { send_to: sendTo, transport_type: 'beacon' });
}

/** A Clarity tag on this session (e.g. step=checkout), to filter recordings. */
export function tagSession(key: string, value: string | number): void {
  if (typeof window === 'undefined' || !PROD_HOSTNAMES.includes(window.location.hostname)) return;
  window.clarity?.('set', key, String(value));
}
