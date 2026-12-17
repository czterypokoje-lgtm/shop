/**
 * Trade accounts for garages and locksmiths: up to 35% off the articles, on an
 * order of at least €100 at the trade price (owner, 17 December 2026).
 *
 * The floor is what makes it pay. An article is never sold below cost / 0.75,
 * so from €100 (€82.64 without btw) at least a quarter is left: more than the
 * €15.35 the parcel and the payment cost, and the €5 every order has to leave.
 * On 17 December that held 26 of the 932 articles above 35% off.
 *
 * Pure and shared: the browser shows what the order API charges.
 */
export const TRADE_PERCENT = 35;
export const TRADE_FROM = 100;
const COST_SHARE = 0.75;
const VAT = 1.21;

/** Incl. btw. Null: no trade price, because the purchase price is unknown or leaves no room. */
export function tradePrice(price: number | null, cost: number | null | undefined): number | null {
  if (price == null || !(price > 0) || cost == null || !(cost > 0)) return null;
  const p = Math.max(Math.round(price * (100 - TRADE_PERCENT)) / 100, Math.ceil((cost / COST_SHARE) * VAT * 100) / 100);
  return p < price ? p : null;
}

/** The articles at the trade price, without services or postage: what the €100 is counted on. */
export const tradeTotal = (lines: { price: number; trade: number | null | undefined; quantity: number }[]) =>
  Math.round(lines.reduce((s, l) => s + (l.trade ?? l.price) * l.quantity, 0) * 100) / 100;

/** Whether this basket gets the trade prices. `trade` is only ever filled in for a logged-in partner. */
export const tradeApplies = (lines: { price: number; trade: number | null | undefined; quantity: number }[]) =>
  lines.some((l) => l.trade != null) && tradeTotal(lines) >= TRADE_FROM;
