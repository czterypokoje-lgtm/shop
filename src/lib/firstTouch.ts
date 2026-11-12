import { PROD_HOSTNAMES, readConsent } from '@/lib/consent';
import { buildFirstTouch, sanitizeTouch, shouldReplaceTouch, type FirstTouch } from '@/lib/orderSource';

/*
 * The browser half of "where did this order come from" (see orderSource.ts).
 *
 * The first page of a visit is remembered in sessionStorage (this tab only, gone
 * when it closes) so the checkout, several pages later, can hand it over.
 *
 * CONSENT. Remembering utm values, the referrer and the landing page is
 * measurement, so it happens only when the visitor has accepted statistics or
 * marketing (src/lib/consent.ts). With neither, nothing is written, and at
 * checkout nothing is read even if it was written before the choice was
 * withdrawn. The one thing that does not need this is the ad click id the main
 * site keeps in its own as24_clickid cookie before any choice: the checkout
 * route reads that cookie from the request itself, exactly as the chat does.
 *
 * The honest limit: a visitor who accepts on their second page has already
 * left the landing page, so the first touch we can record for them is the page
 * where they accepted (document.referrer still names who sent them).
 */

const KEY = 'as24_first_touch';

function allowed(): boolean {
  const consent = readConsent();
  return !!consent && (consent.statistics || consent.marketing);
}

function stored(): FirstTouch | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    return raw ? sanitizeTouch(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Remember this page as the first touch, unless the visitor has not agreed or an earlier one already stands. */
export function captureFirstTouch(): void {
  if (typeof window === 'undefined' || !allowed()) return;
  try {
    const incoming = buildFirstTouch({
      search: window.location.search,
      referrer: document.referrer,
      pathname: window.location.pathname,
      ownHosts: [...PROD_HOSTNAMES, window.location.hostname],
    });
    if (!shouldReplaceTouch(stored(), incoming)) return;
    window.sessionStorage.setItem(KEY, JSON.stringify(incoming));
  } catch {
    // Storage blocked: the order simply carries no first touch from the browser.
  }
}

/** What the checkout sends along. Empty when the visitor has not agreed (or has withdrawn). */
export function readFirstTouch(): FirstTouch {
  if (typeof window === 'undefined' || !allowed()) return {};
  return stored() ?? {};
}
