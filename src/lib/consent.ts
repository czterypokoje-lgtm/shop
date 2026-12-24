/**
 * Consent state — replaces the iubenda Cookie Solution.
 *
 * Three categories. "necessary" is always on and covers nothing that stores
 * personal data; the other two are opt-in and start denied, which is what the
 * AVG (and the Telecommunicatiewet art. 11.7a) requires for a Dutch audience.
 *
 * The stored record is versioned: bump CONSENT_VERSION whenever the categories
 * or the banner wording change, and every visitor is asked again — you cannot
 * rely on consent given for a different set of purposes.
 */

// 2: Meta (Facebook / Instagram) added to the marketing category.
// 3: Microsoft Advertising in the shop. The service site and the shop share this record, so the number is the same in both.
export const CONSENT_VERSION = 3;
export const CONSENT_KEY = 'as24_consent';
/** Mirrors the choice into a cookie so the server could read it later if needed. */
export const CONSENT_COOKIE = 'as24_consent';
/** How long a choice stands before we ask again. AVG has no fixed term; 6 months is common practice. */
export const CONSENT_MAX_AGE_DAYS = 182;

export interface ConsentState {
  version: number;
  /** ISO timestamp — this is the proof that consent was given, and when. */
  at: string;
  statistics: boolean;
  marketing: boolean;
}

export const DENIED: Omit<ConsentState, 'at' | 'version'> = {
  statistics: false,
  marketing: false,
};

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: (...args: unknown[]) => void;
    oaiq?: ((...args: unknown[]) => void) & { q: unknown[][] };
    fbq?: MetaPixel;
    uetq?: unknown[];
    _fbq?: MetaPixel;
    /** Set once this page has initialised the Meta pixel. */
    __as24MetaPixel?: true;
  }
}

/** Meta's own stub shape: calls queue up until fbevents.js loads and takes over. */
type MetaPixel = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: MetaPixel;
  loaded: boolean;
  version: string;
};

/**
 * The choice as recorded in the cookie: "10" is statistics yes, marketing no.
 *
 * The fallback for every device where localStorage is not available. It
 * carries no timestamp — the cookie's own max-age is what expires it.
 */
function readConsentCookie(): ConsentState | null {
  if (typeof document === 'undefined') return null;

  const raw = document.cookie
    .split('; ')
    .find((c) => c.startsWith(`${CONSENT_COOKIE}=`))
    ?.slice(CONSENT_COOKIE.length + 1);

  const value = raw ? decodeURIComponent(raw) : '';
  if (!/^[01]{2}$/.test(value)) return null;

  return {
    version: CONSENT_VERSION,
    at: new Date().toISOString(),
    statistics: value[0] === '1',
    marketing: value[1] === '1',
  };
}

/** Reads the stored choice, or null when the visitor has not decided yet. */
export function readConsent(): ConsentState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY);
    if (!raw) return readConsentCookie();
    const parsed = JSON.parse(raw) as ConsentState;

    // A record from an older wording is not consent for the current one.
    if (parsed.version !== CONSENT_VERSION) return null;

    const ageDays =
      (Date.now() - new Date(parsed.at).getTime()) / (1000 * 60 * 60 * 24);
    if (!Number.isFinite(ageDays) || ageDays > CONSENT_MAX_AGE_DAYS) return null;

    return parsed;
  } catch {
    // Private mode, blocked storage, corrupt JSON — try the cookie instead.
    return readConsentCookie();
  }
}

export function writeConsent(choice: { statistics: boolean; marketing: boolean }): ConsentState {
  const before = readConsent();
  const state: ConsentState = {
    version: CONSENT_VERSION,
    at: new Date().toISOString(),
    statistics: choice.statistics,
    marketing: choice.marketing,
  };
  /*
   * The cookie is written first, and separately.
   *
   * These used to share one try block with localStorage first, so on a device
   * where localStorage throws — Safari in private browsing, or storage blocked
   * for an insecure origin — the write failed before the cookie line ran and
   * nothing was recorded at all. The banner then came back on every single
   * page load, with no way for the visitor to ever get rid of it.
   */
  try {
    const maxAge = CONSENT_MAX_AGE_DAYS * 24 * 60 * 60;
    document.cookie = `${CONSENT_COOKIE}=${encodeURIComponent(
      `${state.statistics ? 1 : 0}${state.marketing ? 1 : 0}`
    )};path=/;max-age=${maxAge};SameSite=Lax`;
  } catch {
    // Cookies blocked as well; the choice still applies for this page view.
  }

  try {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable — the cookie above is the record.
  }
  applyConsent(state);
  notifyConsentChanged();
  stopWithdrawn(!!before?.statistics && !state.statistics, !!before?.marketing && !state.marketing);
  return state;
}

/**
 * Consent taken back: a script that is running cannot be unloaded, so its
 * cookies go and the page starts again without it.
 */
function stopWithdrawn(statistics: boolean, marketing: boolean): void {
  if (!statistics && !marketing) return;
  if (statistics) window.clarity?.('consent', false);
  const theirs = [statistics && '_ga|_clck|_clsk', marketing && '_gcl_|_fbp|_fbc|_uet|__opp|__obref|__oaiq'].filter(Boolean).join('|');
  for (const name of document.cookie.split('; ').map((c) => c.split('=')[0])) {
    if (!new RegExp(`^(${theirs})`).test(name)) continue;
    for (const domain of ['', ';domain=.autosleutel24.nl']) document.cookie = `${name}=;path=/;max-age=0${domain}`;
  }
  window.location.reload();
}

const GA4_ID = 'G-C4WR7TYCTV';
const ADS_ID = 'AW-18511036958';
const googleStarted = { statistics: false, marketing: false };

/**
 * GA4 and Google Ads through one gtag.js, only after consent: GA4 with
 * statistics, Ads with marketing, nothing at all without either. GA4 is the
 * property the service site uses as well, so a journey from ad through service
 * page and shop to payment stays one journey. Only on the real domain: the
 * Vercel demo and localhost never count as visitors.
 *
 * Until 23 Dec 2026 gtag.js loaded for everybody with Consent Mode on "denied",
 * which still sent every visitor's address and page to Google.
 */
function startGoogle(statistics: boolean, marketing: boolean): void {
  if (!PROD_HOSTNAMES.includes(window.location.hostname) || /\/vakhandel\//.test(window.location.pathname)) return;
  if (!statistics && !marketing) return;

  if (!window.gtag) {
    window.dataLayer = window.dataLayer || [];
    // gtag only reads its own `arguments` object; a plain array is ignored.
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
    window.gtag('consent', 'default', {
      analytics_storage: statistics ? 'granted' : 'denied',
      ad_storage: marketing ? 'granted' : 'denied',
      ad_user_data: marketing ? 'granted' : 'denied',
      ad_personalization: marketing ? 'granted' : 'denied',
      functionality_storage: 'granted', security_storage: 'granted', personalization_storage: 'denied',
    });
    window.gtag('set', 'ads_data_redaction', true);
    window.gtag('js', new Date());
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${statistics ? GA4_ID : ADS_ID}`;
    document.head.appendChild(script);
  }
  if (statistics && !googleStarted.statistics) window.gtag('config', GA4_ID, { content_group: 'webshop' });
  if (marketing && !googleStarted.marketing) window.gtag('config', ADS_ID);
  googleStarted.statistics ||= statistics;
  googleStarted.marketing ||= marketing;
}

/** gtag for lib/track.ts, or undefined without consent. Starts the tag if a page's first event comes before the banner has run. */
export function googleTag(): Window['gtag'] {
  const choice = getConsentSnapshot();
  if (choice) startGoogle(choice.statistics, choice.marketing);
  return window.gtag;
}

/**
 * Passes the choice on and starts any script that was held back. Safe to call
 * repeatedly.
 */
export function applyConsent(state: ConsentState | null): void {
  if (typeof window === 'undefined') return;
  // The office's approval page shows a customer's details behind a secret address: nothing measures there.
  if (/\/vakhandel\//.test(window.location.pathname)) return;

  const statistics = state?.statistics ?? false;
  const marketing = state?.marketing ?? false;

  window.dataLayer = window.dataLayer || [];
  startGoogle(statistics, marketing);
  window.gtag?.('consent', 'update', {
    analytics_storage: statistics ? 'granted' : 'denied',
    ad_storage: marketing ? 'granted' : 'denied',
    ad_user_data: marketing ? 'granted' : 'denied',
    ad_personalization: marketing ? 'granted' : 'denied',
  });

  // Microsoft Advertising has its own consent channel and does not read Google's.
  (window.uetq ||= []).push('consent', 'update', { ad_storage: marketing ? 'granted' : 'denied' });

  // Let GTM trigger tags that wait for a decision.
  window.dataLayer.push({
    event: 'consent_update',
    consent_statistics: statistics,
    consent_marketing: marketing,
  });

  /*
   * One Clarity project per page: Clarity runs a single recorder per page. The
   * shop records into y6cltt94dd, the project the service site uses through
   * GTM, so a visitor's whole journey sits in one project.
   */
  if (statistics) loadWebshopClarity();
  if (marketing) loadOpenAIPixel();
  if (marketing) loadMicrosoftUet();
  if (marketing) loadMetaPixel();
  // Consent withdrawn after the pixel loaded: tell it to stop sending.
  else window.fbq?.('consent', 'revoke');
}

/**
 * Microsoft Advertising (Bing) tag: the same account as the service site. Only
 * loaded after marketing consent. Sales are reported from lib/track.ts and wait
 * in window.uetq until the script has loaded.
 */
const UET_ID = '97270067';

function loadMicrosoftUet(): void {
  if (!PROD_HOSTNAMES.includes(window.location.hostname) || document.getElementById('ms-uet')) return;
  const script = document.createElement('script');
  script.id = 'ms-uet';
  script.async = true;
  script.src = `https://bat.bing.net/bat.js?ti=${UET_ID}`;
  script.onload = () => {
    const UET = (window as unknown as { UET?: new (o: object) => unknown[] }).UET;
    if (!UET) return;
    window.uetq = new UET({ ti: UET_ID, enableAutoSpaTracking: true, q: window.uetq });
    window.uetq.push('pageLoad');
  };
  document.head.appendChild(script);
}

/**
 * Meta (Facebook / Instagram) pixel. Like the OpenAI pixel it is not Consent
 * Mode aware, so it is not loaded at all until marketing consent is granted.
 *
 * The ID comes from NEXT_PUBLIC_META_PIXEL_ID (Events Manager → Data sources);
 * without it nothing loads, so the shop runs unchanged until a pixel exists.
 * The pixel reports PageView on its own, including on client-side navigation;
 * shop events (ViewContent, AddToCart, Purchase …) go through lib/track.ts.
 */
const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID;

export function loadMetaPixel(): void {
  if (typeof window === 'undefined' || !META_PIXEL_ID) return;
  if (!PROD_HOSTNAMES.includes(window.location.hostname)) return;
  if (window.__as24MetaPixel) {
    window.fbq?.('consent', 'grant');
    return;
  }
  window.__as24MetaPixel = true;

  if (!window.fbq) {
    const n = ((...args: unknown[]) => {
      if (n.callMethod) n.callMethod(...args);
      else n.queue.push(args);
    }) as MetaPixel;
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [];
    window.fbq = n;
    window._fbq = n;

    const s = document.createElement('script');
    s.id = 'meta-pixel';
    s.async = true;
    s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(s);
  }

  window.fbq('init', META_PIXEL_ID);
  window.fbq('track', 'PageView');
}

/**
 * Microsoft Clarity records sessions and is not Consent Mode aware, so unlike
 * the Google tags it must not be loaded at all until the visitor agrees.
 *
 * This is the project shared with the service site (same ID there, same
 * reasoning in that repo's consent.ts) -- one continuous session as a
 * visitor moves from the service site into the shop.
 */
const CLARITY_ID = 'y9gjejwp8z';
let clarityRequested = false;

export const PROD_HOSTNAMES = ['www.autosleutel24.nl', 'autosleutel24.nl'];

/** Not called any more (see applyConsent); kept so the service-site project can be restored in one line. */
export function loadClarity(): void {
  if (typeof window === 'undefined' || clarityRequested) return;
  if (!PROD_HOSTNAMES.includes(window.location.hostname)) return;
  if (document.getElementById('ms-clarity')) return;
  clarityRequested = true;

  const s = document.createElement('script');
  s.id = 'ms-clarity';
  s.async = true;
  s.src = `https://www.clarity.ms/tag/${CLARITY_ID}`;
  document.head.appendChild(s);
}

/**
 * The Clarity project the shop records into: the same one the service site
 * loads through GTM. Filter by /webshop URLs in Clarity to see the shop alone.
 * The separate webshop project (z2c9g6qdhj) never showed any data.
 */
const WEBSHOP_CLARITY_ID = 'y6cltt94dd';
let webshopClarityRequested = false;

export function loadWebshopClarity(): void {
  if (typeof window === 'undefined' || webshopClarityRequested) return;
  if (!PROD_HOSTNAMES.includes(window.location.hostname)) return;
  if (document.getElementById('ms-clarity-webshop')) return;
  webshopClarityRequested = true;

  // The tag calls window.clarity() as soon as it runs; without this queue it throws and nothing records.
  if (!window.clarity) {
    const q = ((...args: unknown[]) => {
      q.q.push(args);
    }) as { q: unknown[][] } & ((...args: unknown[]) => void);
    q.q = [];
    window.clarity = q;
  }

  const s = document.createElement('script');
  s.id = 'ms-clarity-webshop';
  s.async = true;
  s.src = `https://www.clarity.ms/tag/${WEBSHOP_CLARITY_ID}`;
  document.head.appendChild(s);
}

/**
 * OpenAI Ads Manager pixel (ads.openai.com). Same reasoning as Clarity above:
 * it is a marketing/ad-matching pixel, not a Consent-Mode-aware Google tag,
 * so it must not load at all until marketing consent is actually granted —
 * loading it under "denied" would defeat the point of asking.
 */
const OPENAI_PIXEL_ID = 'NgrU53SbdM3WdR4Kjvyp6Z';
let openaiPixelRequested = false;

export function loadOpenAIPixel(): void {
  if (typeof window === 'undefined' || openaiPixelRequested) return;
  if (!PROD_HOSTNAMES.includes(window.location.hostname)) return;
  if (window.oaiq) return;
  openaiPixelRequested = true;

  const q = ((...args: unknown[]) => {
    q.q.push(args);
  }) as { q: unknown[][] } & ((...args: unknown[]) => void);
  q.q = [];
  window.oaiq = q;

  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://bzrcdn.openai.com/sdk/oaiq.min.js';
  document.head.appendChild(s);

  window.oaiq('init', { pixelId: OPENAI_PIXEL_ID });
}

/** Opens the preferences panel from anywhere (footer link, cookie policy page). */
export const OPEN_PREFERENCES_EVENT = 'as24:open-consent';

export function openConsentPreferences(): void {
  window.dispatchEvent(new CustomEvent(OPEN_PREFERENCES_EVENT));
}

/* ──────────────────────────────────────────────────────────────────────────
   External store
   ──────────────────────────────────────────────────────────────────────────
   The stored choice lives in localStorage, which does not exist during SSR.
   Reading it in an effect and calling setState causes a cascading render
   (react-hooks/set-state-in-effect), so it is exposed as an external store
   for useSyncExternalStore instead.

   getSnapshot must return a stable reference or React re-renders forever,
   hence the cache — it is refreshed only when the choice actually changes.
   ────────────────────────────────────────────────────────────────────────── */

const CONSENT_CHANGED_EVENT = 'as24:consent-changed';

let snapshot: ConsentState | null = null;
let snapshotLoaded = false;

function refreshSnapshot(): void {
  snapshot = readConsent();
  snapshotLoaded = true;
}

export function subscribeConsent(onChange: () => void): () => void {
  const handler = () => {
    refreshSnapshot();
    onChange();
  };
  window.addEventListener(CONSENT_CHANGED_EVENT, handler);
  return () => window.removeEventListener(CONSENT_CHANGED_EVENT, handler);
}

export function getConsentSnapshot(): ConsentState | null {
  if (!snapshotLoaded) refreshSnapshot();
  return snapshot;
}

/** Server render has no stored choice, so the banner is never in the SSR HTML. */
export function getConsentServerSnapshot(): ConsentState | null {
  return null;
}

function notifyConsentChanged(): void {
  refreshSnapshot();
  window.dispatchEvent(new CustomEvent(CONSENT_CHANGED_EVENT));
}
