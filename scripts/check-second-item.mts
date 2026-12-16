/* Run: npx tsx scripts/check-second-item.mts — 10% off the second key, emergency key or housing, and the invoice adds up. */
import assert from 'node:assert/strict';
import { offersSecondKey, secondKeyDiscount } from '../src/lib/services';
import { invoiceLines, invoiceTotals } from '../src/lib/invoice';

for (const c of ['behuizingen', 'noodsleutels', 'afstandsbedieningen']) {
  assert.equal(secondKeyDiscount(c, 24.99, 1), 0);
  assert.equal(secondKeyDiscount(c, 24.99, 2), 2.5);
  assert.equal(secondKeyDiscount(c, 24.99, 3), 2.5);
  assert.equal(secondKeyDiscount(c, 24.99, 4), 5);
}
assert.equal(secondKeyDiscount('accessoires', 24.99, 2), 0);
assert.equal(offersSecondKey('behuizingen', 'Behuizing', 1), false);
assert.equal(offersSecondKey('behuizingen', 'Behuizing', null), true);

const item = { slug: 'x', title: 'Behuizing', quantity: 2, service: 'product_only', unitPrice: 24.99, surcharge: 0, discount: 2.5, lineTotal: 47.48 };
const lines = invoiceLines([item] as never, 4.99);
assert.equal(lines.length, 3);
const t = invoiceTotals(lines, 52.47);
assert.ok(Math.abs(t.subtotal - 52.47 / 1.21) < 0.02, String(t.subtotal));
console.log('ok');
