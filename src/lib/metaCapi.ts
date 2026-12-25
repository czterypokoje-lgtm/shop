/**
 * Reports a paid order to Meta from our own server (Conversions API).
 *
 * The pixel on /bedankt reports the same sale from the browser, but an ad
 * blocker or a browser's tracking protection stops that request while the
 * purchase itself went through. This sends it server to server, with the order
 * number as event_id, so Meta counts a sale it received twice only once.
 *
 * Consent is not decided here. The caller (api/meta/purchase) only gets this
 * far for a browser whose as24_consent cookie says marketing was accepted, and
 * that is the same rule the pixel follows. Without it nothing is built or sent.
 *
 * What leaves: the order number, amount and articles, the visitor's IP address
 * and browser string, Meta's own _fbp / _fbc values, and the e-mail address and
 * phone number as SHA-256 hashes. Never a name, address or number plate.
 *
 * No imports from the app on purpose: tests/metaCapi.test.mjs runs this file
 * with plain Node.
 */
import { createHash } from 'node:crypto';

/** Graph API version of the /events call. v26.0 was released 29 July 2026; Meta keeps a version for about two years. */
export const META_GRAPH_VERSION = 'v26.0';

/** Meta refuses an event that is more than 7 days old. */
export const META_MAX_EVENT_AGE_SECONDS = 7 * 24 * 60 * 60;

export interface MetaPurchase {
  orderNumber: string;
  value: number;
  /** When the order was paid, in seconds since 1970. */
  paidAt: number;
  items: { id: string; quantity: number; price: number }[];
  /** The page the sale was reported from, without a query string. */
  sourceUrl: string;
  email?: string | null;
  phone?: string | null;
  /** 'NL' or 'BE': decides the country code of a phone number written as 06… / 04…. */
  country?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  fbp?: string | null;
  fbc?: string | null;
}

const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

/** Meta's rule for an e-mail address: trimmed and lower case before hashing. */
export function hashedEmail(email: string | null | undefined): string | null {
  const clean = String(email ?? '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean) ? sha256(clean) : null;
}

/**
 * Digits only, with the country code and without "+" or a leading zero:
 * "06 12 34 56 78" becomes 31612345678. Null when it cannot be a phone number.
 */
export function phoneDigits(phone: string | null | undefined, country?: string | null): string | null {
  const raw = String(phone ?? '').replace(/[^\d+]/g, '');
  if (!raw) return null;
  let digits: string;
  if (raw.startsWith('+')) digits = raw.slice(1);
  else if (raw.startsWith('00')) digits = raw.slice(2);
  else if (raw.startsWith('0')) digits = `${country === 'BE' ? '32' : '31'}${raw.slice(1)}`;
  else digits = raw;
  digits = digits.replace(/\D/g, '');
  return digits.length >= 9 && digits.length <= 15 ? digits : null;
}

export function hashedPhone(phone: string | null | undefined, country?: string | null): string | null {
  const digits = phoneDigits(phone, country);
  return digits ? sha256(digits) : null;
}

/** One cookie out of a Cookie header, URL-decoded; null when absent. */
export function readCookie(cookieHeader: string | null | undefined, name: string): string | null {
  const raw = cookieHeader?.split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

/**
 * True only when the visitor's stored choice says marketing was accepted.
 * The cookie is "<statistics><marketing>" as written by lib/consent.ts: "01" or "11".
 */
export function marketingConsent(cookieHeader: string | null | undefined): boolean {
  const value = readCookie(cookieHeader, 'as24_consent');
  return value !== null && /^[01]{2}$/.test(value) && value[1] === '1';
}

const FBP = /^fb\.\d\.\d{10,}\.\d+$/;
const FBC = /^fb\.\d\.\d{10,}\.[\w-]{1,500}$/;

/** Meta's browser id from the _fbp cookie, or null when it is not one. */
export const cleanFbp = (value: string | null | undefined): string | null => (value && FBP.test(value) ? value : null);

/** Meta's click id from the _fbc cookie, or null when it is not one. */
export const cleanFbc = (value: string | null | undefined): string | null => (value && FBC.test(value) ? value : null);

/** The _fbc value Meta's own script would have written for this ad click, for when that script was blocked. */
export function fbcFromClickId(fbclid: string | null | undefined, seenAtMs: number): string | null {
  const id = String(fbclid ?? '').trim();
  return cleanFbc(id ? `fb.1.${Math.floor(seenAtMs)}.${id}` : null);
}

/** The event as the Conversions API expects it. Absent values are left out, never sent empty. */
export function buildPurchaseEvent(sale: MetaPurchase, nowSeconds: number = Math.floor(Date.now() / 1000)): Record<string, unknown> {
  const em = hashedEmail(sale.email);
  const ph = hashedPhone(sale.phone, sale.country);
  const fbp = cleanFbp(sale.fbp);
  const fbc = cleanFbc(sale.fbc);
  const ip = sale.ip && sale.ip !== 'unknown' ? sale.ip : null;
  const items = sale.items.filter((i) => i.id && i.quantity > 0);

  return {
    event_name: 'Purchase',
    // Never in the future: Meta refuses that, and server clocks differ by a second or two.
    event_time: Math.min(Math.floor(sale.paidAt), nowSeconds),
    // The pixel sends the same order number as eventID (lib/track.ts); that pair is what Meta de-duplicates on.
    event_id: sale.orderNumber,
    action_source: 'website',
    event_source_url: sale.sourceUrl,
    user_data: {
      ...(em ? { em: [em] } : {}),
      ...(ph ? { ph: [ph] } : {}),
      ...(ip ? { client_ip_address: ip } : {}),
      ...(sale.userAgent ? { client_user_agent: sale.userAgent.slice(0, 500) } : {}),
      ...(fbp ? { fbp } : {}),
      ...(fbc ? { fbc } : {}),
    },
    custom_data: {
      currency: 'EUR',
      value: Math.round(sale.value * 100) / 100,
      order_id: sale.orderNumber,
      content_type: 'product',
      content_ids: items.map((i) => i.id),
      contents: items.map((i) => ({ id: i.id, quantity: i.quantity, item_price: Math.round(i.price * 100) / 100 })),
      num_items: items.reduce((n, i) => n + i.quantity, 0),
    },
  };
}

export type MetaSendResult = 'sent' | 'not-configured' | 'too-old' | 'refused' | 'failed';

/**
 * Sends one purchase. Never throws: reporting a sale must not break the page
 * that reports it. The token travels in the request body, not in the URL, so
 * it cannot end up in an access log.
 */
export async function sendPurchase(
  sale: MetaPurchase,
  config: { pixelId?: string | null; accessToken?: string | null; testEventCode?: string | null },
  fetchImpl: typeof fetch = fetch,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<MetaSendResult> {
  if (!config.pixelId || !/^\d{10,20}$/.test(config.pixelId) || !config.accessToken) return 'not-configured';
  if (nowSeconds - sale.paidAt > META_MAX_EVENT_AGE_SECONDS) return 'too-old';

  try {
    const res = await fetchImpl(`https://graph.facebook.com/${META_GRAPH_VERSION}/${config.pixelId}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [buildPurchaseEvent(sale, nowSeconds)],
        access_token: config.accessToken,
        // Set while testing only: the event then shows under "Test events" and is not counted.
        ...(config.testEventCode ? { test_event_code: config.testEventCode } : {}),
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) return 'sent';
    // Meta's own error code and type say what is wrong (expired token, wrong pixel). No customer data in them.
    const detail = await res.json().then((j: { error?: { code?: unknown; type?: unknown } }) => j?.error, () => null);
    console.error('[meta] purchase not accepted', JSON.stringify({ status: res.status, code: detail?.code ?? null, type: detail?.type ?? null }));
    return 'refused';
  } catch (error) {
    console.error('[meta] purchase report failed', error instanceof Error ? error.name : 'unknown');
    return 'failed';
  }
}
