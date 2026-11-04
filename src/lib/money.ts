/*
 * Kept free of the catalogue on purpose: a client component that imported
 * formatPrice from '@/lib/catalog' pulled the whole catalogue JSON — supplier
 * slugs, raw descriptions, purchase prices — into the browser bundle.
 */

/**
 * Shipping: €4,99, free from €29,99 (the office's rule, November 2026) —
 * matches the market reference rather than undercutting or trailing it.
 *
 * Raised from €25,00. Twenty places quote this figure — the bar above the
 * navigation, every product tile, the buy box, the basket, the terms, the
 * FAQ, llms.txt and the Google feed — and all of them read it from here, so
 * the threshold is changed in one line and can never disagree with what the
 * basket actually charges. Nothing else about those places changed: the bar
 * states the number the way it always did.
 */
export const SHIPPING_COST = 4.99;
export const FREE_SHIPPING_FROM = 29.99;

export function shippingFor(basketTotal: number): number {
  return basketTotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_COST;
}

export function formatPrice(value: number | null): string {
  if (value == null) return 'op aanvraag';
  return `€${value.toFixed(2).replace('.', ',')}`;
}

export const VAT_RATE = 0.21;
