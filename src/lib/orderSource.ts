import type { SupabaseClient } from '@supabase/supabase-js';

/*
 * Where an order came from: the first touch of the visit that ended in it.
 * Step 1 of the tracking plan (docs: 09_shop_tracking_plan.md, section 6).
 *
 * What is kept, and why only this:
 *  - the ad click ids (Google, Microsoft, OpenAI): they are what lets the
 *    office tie an order to the click that paid for it;
 *  - utm_source / utm_medium / utm_campaign, Google's gad_campaignid and kw
 *    (the Final URL suffix of 0064 in the CRM): which campaign and keyword;
 *  - fbclid: a Meta ad click;
 *  - the referrer, as host + path only, and the landing page, as a path only.
 *    Query strings are dropped on purpose: /zoeken?q=... can hold a number
 *    plate or a name, and nothing here needs them.
 * One line of label (`source`) is derived from those, so a person can read it.
 *
 * Nothing here decides whether the visitor may be measured. The browser side
 * (src/lib/firstTouch.ts) only captures utm / referrer / landing after consent
 * and the checkout route only reads the click-id cookie the main site already
 * sets for every ad visitor. This file cleans and stores what it is given.
 *
 * Fail-safe by construction: storeOrderSource() runs after the order exists and
 * never throws, so a column that has not been added yet (supabase/0080) or a
 * database hiccup costs the attribution, never the order.
 */

export const CLICK_ID_KEYS = ['gclid', 'wbraid', 'gbraid', 'msclkid', 'oppref'] as const;
export const CAMPAIGN_KEYS = ['fbclid', 'utm_source', 'utm_medium', 'utm_campaign', 'campaign_id', 'keyword'] as const;
const TEXT_KEYS = ['referrer', 'landing_page'] as const;

export type TouchKey = (typeof CLICK_ID_KEYS)[number] | (typeof CAMPAIGN_KEYS)[number] | (typeof TEXT_KEYS)[number];
export type FirstTouch = Partial<Record<TouchKey, string>>;

/** The labels written to orders.source. */
export type OrderSource = 'ads' | 'shopping' | 'meta' | 'campaign' | 'organic' | 'referral' | 'website' | 'direct';

/** Longest value kept per field. Click ids are long and must survive unaltered (oppref especially). */
const MAX: Record<TouchKey, number> = {
  gclid: 500, wbraid: 500, gbraid: 500, msclkid: 500, oppref: 500, fbclid: 500,
  utm_source: 100, utm_medium: 100, utm_campaign: 150, campaign_id: 40, keyword: 100,
  referrer: 300, landing_page: 200,
};

/** Columns on public.orders, written by supabase/0080_order_source.sql. */
export const ORDER_SOURCE_COLUMNS = ['source', ...CLICK_ID_KEYS, ...CAMPAIGN_KEYS, ...TEXT_KEYS] as const;

const CONTROL = /[\u0000-\u001f\u007f]/g;

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const t = value.replace(CONTROL, '').trim();
  return t ? t.slice(0, max) : null;
}

const OWN_SITE_MARK = '(eigen site) ';

/**
 * host + path of a referrer, without scheme, query or fragment. Takes a full
 * URL (document.referrer) or one already cleaned ("google.com/search"), so a
 * value can be sanitised twice and come out the same.
 */
function referrerOf(value: unknown): string | null {
  let raw = text(value, 600);
  if (!raw) return null;
  const own = raw.startsWith(OWN_SITE_MARK);
  if (own) raw = raw.slice(OWN_SITE_MARK.length);
  try {
    const u = new URL(raw.includes('://') ? raw : `https://${raw}`);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const clean = `${u.hostname.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname}`;
    return `${own ? OWN_SITE_MARK : ''}${clean}`.slice(0, MAX.referrer);
  } catch {
    return null;
  }
}

/** A landing page is a path on our own site: starts with "/", no query, no fragment. */
function landingOf(value: unknown): string | null {
  const raw = text(value, 400);
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return null;
  return raw.split(/[?#]/)[0].slice(0, MAX.landing_page) || null;
}

/** Whatever comes in (a request body, sessionStorage), out comes only known keys with clean, capped strings. */
export function sanitizeTouch(raw: unknown): FirstTouch {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const src = raw as Record<string, unknown>;
  const out: FirstTouch = {};
  for (const key of [...CLICK_ID_KEYS, ...CAMPAIGN_KEYS]) {
    const v = text(src[key], MAX[key]);
    if (v) out[key] = v;
  }
  const referrer = referrerOf(src.referrer);
  if (referrer) out.referrer = referrer;
  const landing = landingOf(src.landing_page);
  if (landing) out.landing_page = landing;
  return out;
}

/** The click ids in the main site's `as24_clickid` cookie value (a JSON object, URL-encoded). */
export function clickIdsFromCookie(cookieHeader: string | null | undefined): FirstTouch {
  try {
    const raw = cookieHeader?.match(/(?:^|;\s*)as24_clickid=([^;]+)/)?.[1];
    if (!raw) return {};
    const parsed = JSON.parse(decodeURIComponent(raw)) as unknown;
    const picked: Record<string, unknown> = {};
    for (const key of CLICK_ID_KEYS) picked[key] = (parsed as Record<string, unknown>)?.[key];
    return sanitizeTouch(picked);
  } catch {
    return {};
  }
}

/** Click ids from the browser's first touch win; the cookie fills what is missing. */
export function mergeClickIds(touch: FirstTouch, fromCookie: FirstTouch): FirstTouch {
  const merged: FirstTouch = { ...touch };
  for (const key of CLICK_ID_KEYS) if (!merged[key] && fromCookie[key]) merged[key] = fromCookie[key];
  return merged;
}

/* ── reading a landing ────────────────────────────────────────────────── */

export interface Landing {
  search: string;
  referrer: string;
  pathname: string;
  /** Hostnames that count as ours: the shop and the main site share one. */
  ownHosts: string[];
}

/**
 * What the landing page says about where the visitor came from. Own-site
 * referrers are kept as "website" markers by classifySource, not hidden.
 */
export function buildFirstTouch({ search, referrer, pathname, ownHosts }: Landing): FirstTouch {
  const params = new URLSearchParams(search);
  const raw: Record<string, unknown> = {
    referrer,
    landing_page: pathname,
    campaign_id: params.get('gad_campaignid'),
    keyword: params.get('kw'),
  };
  for (const key of [...CLICK_ID_KEYS, 'fbclid', 'utm_source', 'utm_medium', 'utm_campaign']) raw[key] = params.get(key);
  const touch = sanitizeTouch(raw);
  // Our own pages as referrer are not an outside source; keep the fact, flagged, so the label can say "website".
  if (touch.referrer && ownHosts.some((h) => touch.referrer!.split('/')[0] === h.replace(/^www\./, ''))) {
    touch.referrer = `${OWN_SITE_MARK}${touch.referrer}`.slice(0, MAX.referrer);
  }
  return touch;
}

/** True when the touch carries an explicit campaign marker (a click id, a utm value, fbclid, Google's campaign id). */
export function hasCampaignMarker(touch: FirstTouch | null | undefined): boolean {
  if (!touch) return false;
  return [...CLICK_ID_KEYS, ...CAMPAIGN_KEYS].some((k) => !!touch[k]);
}

/**
 * First touch, with one exception: a visit that began as "direct" or a plain
 * page view is replaced by a later landing that carries a campaign marker. A
 * tab left open since morning must not hide the ad click that made someone
 * come back and buy.
 */
export function shouldReplaceTouch(stored: FirstTouch | null | undefined, incoming: FirstTouch): boolean {
  if (!stored || Object.keys(stored).length === 0) return true;
  return hasCampaignMarker(incoming) && !hasCampaignMarker(stored);
}

/* ── the label ────────────────────────────────────────────────────────── */

const SEARCH_ENGINE = /(^|\.)(google|bing|duckduckgo|ecosia|yahoo|qwant|startpage|baidu|yandex|brave|search\.brave)\./i;
const PAID_MEDIUM = /^(cpc|ppc|paid|paidsearch|paid_search|shopping|pmax|display)$/i;

/**
 * One word for the order list. Null when nothing was recorded at all (the
 * visitor had not agreed to measurement and carried no click id), which is not
 * the same as "direct": direct means we looked and there was no source.
 */
export function classifySource(touch: FirstTouch): OrderSource | null {
  const tags = `${touch.utm_source ?? ''} ${touch.utm_medium ?? ''} ${touch.utm_campaign ?? ''}`;
  const paidClick = CLICK_ID_KEYS.some((k) => !!touch[k]);
  const paidMedium = PAID_MEDIUM.test(touch.utm_medium ?? '');

  if (paidClick || paidMedium) return /shopping|pmax|merchant/i.test(tags) ? 'shopping' : 'ads';
  if (touch.fbclid || /(^|\W)(facebook|instagram|meta|fb|ig)(\W|$)/i.test(touch.utm_source ?? '')) return 'meta';
  if (touch.utm_source || touch.utm_medium || touch.utm_campaign) return 'campaign';

  const ref = touch.referrer;
  if (ref) {
    if (ref.startsWith(OWN_SITE_MARK)) return 'website';
    return SEARCH_ENGINE.test(`${ref.split('/')[0]}.`) ? 'organic' : 'referral';
  }
  return touch.landing_page ? 'direct' : null;
}

/** The columns to write, or null when there is nothing to remember. */
export function orderSourceColumns(touch: FirstTouch): Record<string, string> | null {
  const source = classifySource(touch);
  const columns: Record<string, string> = {};
  if (source) columns.source = source;
  for (const key of [...CLICK_ID_KEYS, ...CAMPAIGN_KEYS, ...TEXT_KEYS]) if (touch[key]) columns[key] = touch[key]!;
  return Object.keys(columns).length ? columns : null;
}

/** "Google Ads (gclid), campagne 123" for the office mail and Slack; null when nothing is known. */
export function describeSource(row: Partial<Record<(typeof ORDER_SOURCE_COLUMNS)[number], string | null>> | null | undefined): string | null {
  if (!row?.source) return null;
  const NAME: Record<string, string> = {
    ads: 'advertentie', shopping: 'Google Shopping', meta: 'Meta (Facebook/Instagram)', campaign: 'campagnelink',
    organic: 'zoekmachine (organisch)', referral: 'andere website', website: 'onze eigen site', direct: 'direct',
  };
  const detail = [
    CLICK_ID_KEYS.find((k) => row[k]),
    row.utm_campaign && `utm ${row.utm_campaign}`,
    row.campaign_id && `campagne ${row.campaign_id}`,
    row.keyword && `zoekwoord ${row.keyword}`,
    row.referrer && !row.referrer.startsWith(OWN_SITE_MARK) && `via ${row.referrer}`,
  ].filter(Boolean);
  return `${NAME[row.source] ?? row.source}${detail.length ? ` (${detail.join(', ')})` : ''}`;
}

/* ── writing it ───────────────────────────────────────────────────────── */

/**
 * Remember the source on an order that already exists. Never throws and never
 * blocks the order: if the columns are not there yet (the SQL file has not been
 * run) PostgREST answers with an error, we log one line and move on.
 */
export async function storeOrderSource(
  supabase: SupabaseClient,
  orderId: string,
  fromBrowser: unknown,
  cookieHeader: string | null | undefined,
): Promise<'stored' | 'nothing' | 'failed'> {
  try {
    const touch = mergeClickIds(sanitizeTouch(fromBrowser), clickIdsFromCookie(cookieHeader));
    const columns = orderSourceColumns(touch);
    if (!columns) return 'nothing';
    const { error } = await supabase.from('orders').update(columns).eq('id', orderId);
    if (error) {
      console.warn('Order source not stored', JSON.stringify({ orderId, code: error.code ?? null, message: String(error.message ?? '').slice(0, 120) }));
      return 'failed';
    }
    return 'stored';
  } catch (err) {
    console.warn('Order source not stored', orderId, err instanceof Error ? err.message : 'unknown');
    return 'failed';
  }
}

/** What the notifications show: read after payment, best effort, null before the columns exist. */
export async function readOrderSource(supabase: SupabaseClient, orderId: string): Promise<string | null> {
  try {
    const { data, error } = await supabase
      .from('orders')
      .select(ORDER_SOURCE_COLUMNS.join(', '))
      .eq('id', orderId)
      .maybeSingle();
    if (error || !data) return null;
    return describeSource(data as unknown as Record<string, string | null>);
  } catch {
    return null;
  }
}
