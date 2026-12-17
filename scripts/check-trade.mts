/**
 * The trade price rule, checked over the whole catalogue:
 *   npx tsx scripts/check-trade.mts
 * Every basket that gets the trade prices leaves at least 5 euro after the
 * parcel (15.00) and the payment (0.35), whatever is in it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRADE_FROM, tradeApplies, tradePrice, tradeTotal } from '../src/lib/trade';
import { priceCart } from '../src/lib/cart';

assert.equal(tradePrice(100, 10), 65);
assert.equal(tradePrice(100, 50), 80.67); // the floor: 50 / 0.75 * 1.21
assert.equal(tradePrice(100, 70), null); // the floor is above the shop price
for (const cost of [null, undefined, 0, -1, NaN]) assert.equal(tradePrice(100, cost), null);
assert.equal(tradePrice(null, 10), null);

const line = (price: number, trade: number | null, quantity = 1) => ({ price, trade, quantity });
assert.equal(tradeApplies([line(153.85, 100)]), true);
assert.equal(tradeApplies([line(153.83, 99.99)]), false);
assert.equal(tradeApplies([line(500, null)]), false); // no partner, or nothing with a trade price
assert.equal(tradeTotal([line(20, 13, 2), line(30, null)]), 56);

// The basket: one discount at a time, and nothing changes without an account or below the minimum.
const shop = (trade?: number | null) => () => ({ titleNl: 'Sleutel', price: 40, image: null, category: 'afstandsbedieningen', trade });
const cart = (quantity: number, trade?: number | null) => priceCart([{ slug: 'x', service: 'product_only', quantity }], shop(trade));
assert.equal(cart(4).trade, false);
assert.equal(cart(4).tradeNow, null);
assert.equal(cart(4, 26).totalInc, 104);
assert.equal(cart(4, 26).discountInc, 56);
assert.equal(cart(2, 26).trade, false);
assert.equal(cart(2, 26).tradeNow, 52);
assert.equal(cart(2, 26).totalInc, cart(2).totalInc);

const raw = JSON.parse(readFileSync(new URL('../src/lib/catalog.json', import.meta.url), 'utf8'));
const products: { price?: number | null; marketPrice?: number | null; costPrice?: number | null }[] = Array.isArray(raw) ? raw : raw.products ?? Object.values(raw);
let n = 0;
for (const { costPrice: cost, marketPrice } of products) {
  for (const price of [marketPrice, cost && cost * 1.3, cost && cost * 2, cost && cost * 4]) {
    const t = tradePrice(price ?? null, cost);
    if (t == null) continue;
    const quantity = Math.ceil(TRADE_FROM / t);
    const left = (t * quantity) / 1.21 - cost! * quantity - 15.35;
    assert.ok(left >= 5, `${cost} at ${t}: ${left}`);
    n++;
  }
}
assert.ok(n > 1000);
console.log(`ok, ${n} prices`);
