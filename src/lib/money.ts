/*
 * Kept free of the catalogue on purpose: a client component that imported
 * formatPrice from '@/lib/catalog' pulled the whole catalogue JSON — supplier
 * slugs, raw descriptions, purchase prices — into the browser bundle.
 */

/**
 * Shipping: €4,99, free from €49,99 (the office's rule, November 2026).
 */
export const SHIPPING_COST = 4.99;
export const FREE_SHIPPING_FROM = 49.99;

/** Belgium costs more to reach from the supplier, so it has its own rate. */
export const SHIPPING_COST_BE = 9.99;
export const FREE_SHIPPING_FROM_BE = 99.99;

export type ShipCountry = 'NL' | 'BE';

export function shippingFor(basketTotal: number, country: ShipCountry = 'NL'): number {
  if (country === 'BE') return basketTotal >= FREE_SHIPPING_FROM_BE ? 0 : SHIPPING_COST_BE;
  return basketTotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_COST;
}

export function formatPrice(value: number | null): string {
  if (value == null) return 'op aanvraag';
  return `€${value.toFixed(2).replace('.', ',')}`;
}

export const VAT_RATE = 0.21;
