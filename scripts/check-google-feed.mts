/* eslint-disable @typescript-eslint/ban-ts-comment, @typescript-eslint/no-explicit-any */
// @ts-nocheck — a Node script (uses node:module hooks and .ts imports that the app's tsconfig does not model); run, not compiled.
// node scripts/check-google-feed.mts      (Node 24+; older: node --experimental-strip-types ...)
//
// Self-check for the Google Shopping feed (src/lib/googleFeed.ts, served by src/app/feed/google.xml/route.ts):
// ids unique and stable, brand never the shop's name, only car-owner products, identifiers stated truthfully.
// First on hand-made products, then on the real catalogue exactly as the route reads it. No network:
// the database values are cleared below, so the shop reads the supplier catalogue without overrides.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

for (const key of Object.keys(process.env)) {
  if (/SUPABASE/i.test(key)) delete process.env[key];
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    // "server-only" throws outside Next's server build; here it is just a marker.
    if (specifier === 'server-only') return { url: 'data:text/javascript,', shortCircuit: true };
    const withExt = (s: string) => (/\.(ts|tsx|mts|js|mjs|jsx|json)$/.test(s) ? s : `${s}.ts`);
    if (specifier.startsWith('@/')) return nextResolve(new URL(`../src/${withExt(specifier.slice(2))}`, import.meta.url).href, context);
    if (specifier.startsWith('./') && context.parentURL?.includes('/src/')) return nextResolve(withExt(specifier), context);
    return nextResolve(specifier, context);
  },
  // The app imports its JSON data without an import attribute (the bundler allows it, bare Node does not).
  load(url, context, nextLoad) {
    return url.endsWith('.json') ? nextLoad(url, { ...context, importAttributes: { type: 'json' } }) : nextLoad(url, context);
  },
});

const feed = await import('../src/lib/googleFeed.ts');
const { getShopProducts } = await import('../src/lib/shopCatalog.ts');
const { getProducts } = await import('../src/lib/catalog.ts');
const { isConsumerProduct } = await import('../src/lib/focus.ts');
const { SITE_CONFIG } = await import('../src/config/site.config.ts');

let passed = 0;
const failures: string[] = [];
function check(name: string, fn: () => unknown) {
  try {
    fn();
    passed += 1;
  } catch (e) {
    failures.push(`${name}: ${(e as Error).message.split('\n')[0]}`);
  }
}

/* ── fixtures ─────────────────────────────────────────────────────────── */

const product = (over: Record<string, unknown> = {}) => ({
  id: 'X1',
  slug: 'autosleutel-voor-fiat-x1',
  urlSlug: 'autosleutel-voor-fiat-x1',
  titleNl: 'Autosleutel met afstandsbediening geschikt voor Fiat Panda – 3 knoppen (X1)',
  descriptionNl: '<p>Drie knoppen,&nbsp;433 MHz.</p>',
  category: 'afstandsbedieningen',
  makes: ['Fiat'],
  manufacturer: null,
  price: 58.99,
  image: '/images/products/a.webp',
  images: ['/images/products/a.webp', '/images/products/b.webp'],
  cleanPhoto: true,
  ...over,
});

const none = new Set<string>();
const xmlOf = (p: any, amb = none) => feed.renderItem(feed.feedItem(p, amb));

/* ── id ───────────────────────────────────────────────────────────────── */

check('a unique supplier number stays the id (nothing known to Merchant Center changes)', () => {
  assert.equal(feed.feedId(product(), none), 'X1');
});

check('an id several products share gets a suffix from the slug; each one is different', () => {
  const amb = new Set(['64HU']);
  const a = feed.feedId({ id: '64HU', slug: 'noodsleutel-hu64-f-voor-mercedes-benz-64hu' }, amb);
  const b = feed.feedId({ id: '64HU', slug: 'noodsleutel-hu64-e-voor-mercedes-benz-64hu' }, amb);
  assert.notEqual(a, b);
  assert.match(a, /^64HU-[0-9a-z]{6}$/);
});

check('the suffixed id depends on the product only, not on which twins are in stock', () => {
  const amb = new Set(['64HU']);
  const p = { id: '64HU', slug: 'noodsleutel-hu64-f-voor-mercedes-benz-64hu' };
  assert.equal(feed.feedId(p, amb), feed.feedId({ ...p }, new Set(['64HU'])));
});

check('ambiguousIds finds an id carried twice, and only that', () => {
  const dup = feed.ambiguousIds([{ id: 'A' }, { id: 'B' }, { id: 'A' }, { id: 'C' }, { id: 'A' }]);
  assert.deepEqual([...dup], ['A']);
});

check('an id never exceeds the 50 characters Google allows, even a long ambiguous one', () => {
  const long = 'L'.repeat(80);
  assert.ok(feed.feedId({ id: long, slug: 's' }, new Set([long])).length <= 50);
  assert.ok(feed.feedId({ id: long, slug: 's' }, none).length <= 50);
});

check('an empty supplier id still yields a usable, slug-based id', () => {
  const id = feed.feedId({ id: '', slug: 'some-slug' }, none);
  assert.match(id, /^-[0-9a-z]{6}$/);
});

/* ── brand and identifiers ────────────────────────────────────────────── */

check('a part with a known maker carries that maker as brand', () => {
  const xml = xmlOf(product({ manufacturer: 'Silca' }));
  assert.ok(xml.includes('<g:brand>Silca</g:brand>'));
});

check('a part with no known maker has no brand tag, and never the shop name', () => {
  const xml = xmlOf(product({ manufacturer: null }));
  assert.ok(!xml.includes('<g:brand>'));
  assert.ok(!xml.includes(SITE_CONFIG.name));
});

check('a blank maker counts as no maker', () => {
  assert.ok(!xmlOf(product({ manufacturer: '   ' })).includes('<g:brand>'));
});

check('identifier_exists is "no" for a part with no brand and no identifier', () => {
  assert.ok(xmlOf(product({ manufacturer: null })).includes('<g:identifier_exists>no</g:identifier_exists>'));
});

check('identifier_exists is not claimed for a part with a known maker', () => {
  assert.ok(!xmlOf(product({ manufacturer: 'Xhorse' })).includes('identifier_exists'));
});

check('no gtin and no mpn is ever invented: our article number is not a manufacturer part number', () => {
  for (const manufacturer of [null, 'Silca']) {
    const xml = xmlOf(product({ manufacturer }));
    assert.ok(!xml.includes('<g:gtin>') && !xml.includes('<g:mpn>'));
  }
});

/* ── who is in the feed ───────────────────────────────────────────────── */

check('a car owner product is in', () => assert.equal(feed.skipReason(product()), null));

check('workshop stock is out: accessories, tools, blank transponders, universal remotes', () => {
  for (const category of ['accessoires', 'gereedschap', 'transponders', 'universal-remotes', 'woningsleutels']) {
    assert.equal(feed.skipReason(product({ category })), 'not-consumer', category);
  }
});

check('a blank key known only by its supplier code is out; one with a make is in', () => {
  assert.equal(feed.skipReason(product({ category: 'sleutels-zonder-chip', makes: [] })), 'not-consumer');
  assert.equal(feed.skipReason(product({ category: 'sleutels-zonder-chip', makes: ['Opel'] })), null);
});

check('only car-key coin cells are in, not AA packs', () => {
  assert.equal(feed.skipReason(product({ category: 'batterijen', titleNl: 'Batterij CR2032 3V' })), null);
  assert.equal(feed.skipReason(product({ category: 'batterijen', titleNl: 'AA batterijen 4 stuks' })), 'not-consumer');
});

check('no price, no photo and a marked watermark each keep a product out, with their reason', () => {
  assert.equal(feed.skipReason(product({ price: null })), 'no-price');
  assert.equal(feed.skipReason(product({ image: null })), 'no-photo');
  assert.equal(feed.skipReason(product({ cleanPhoto: false })), 'photo-not-clean');
});

check('buildFeed counts what it left out, by reason', () => {
  const { items, skipped } = feed.buildFeed([product(), product({ category: 'accessoires' }), product({ price: null })], none);
  assert.equal(items.length, 1);
  assert.equal(skipped['not-consumer'], 1);
  assert.equal(skipped['no-price'], 1);
});

/* ── the XML ──────────────────────────────────────────────────────────── */

check('free shipping from the threshold, paid below it', () => {
  assert.ok(xmlOf(product({ price: 49.99 })).includes('<g:price>0.00 EUR</g:price></g:shipping>'));
  assert.ok(xmlOf(product({ price: 18.95 })).includes('<g:price>4.99 EUR</g:price></g:shipping>'));
  assert.ok(xmlOf(product({ price: 68.95 })).includes('<g:country>BE</g:country><g:price>9.99 EUR</g:price>'));
  assert.ok(xmlOf(product({ price: 99.99 })).includes('<g:country>BE</g:country><g:price>0.00 EUR</g:price>'));
});

check('hostile text is escaped and the description is plain text', () => {
  const xml = xmlOf(product({ id: 'A&B<1>', titleNl: 'Sleutel "X" <b>', descriptionNl: '<p>a &amp; b</p>' }));
  assert.ok(xml.includes('<g:id>A&amp;B&lt;1&gt;</g:id>'));
  assert.ok(!xml.includes('<b>'));
  assert.ok(!xml.includes('<p>'));
});

check('title is cut at 150 characters and the extra photos at 10', () => {
  const i = feed.feedItem(product({ titleNl: 'T'.repeat(300), images: Array.from({ length: 20 }, (_, n) => `/i/${n}.webp`) }), none);
  assert.equal(i.title.length, 150);
  assert.equal(i.additionalImageLinks.length, 10);
});

check('the channel header names the shop, the items are in the g: namespace', () => {
  const xml = feed.renderFeed([feed.feedItem(product(), none)]);
  assert.ok(xml.startsWith('<?xml'));
  assert.ok(xml.includes('xmlns:g="http://base.google.com/ns/1.0"'));
  assert.equal((xml.match(/<item>/g) ?? []).length, 1);
});

/* ── the real catalogue, as the route reads it ────────────────────────── */

const all = getProducts('all');
const ambiguous = feed.ambiguousIds(all);
const shop = await getShopProducts();
const { items, skipped } = feed.buildFeed(shop, ambiguous);
const xml = feed.renderFeed(items);

check('the shop catalogue loads without a database and the feed is not empty', () => {
  assert.ok(shop.length > 500, `only ${shop.length} shop products`);
  assert.ok(items.length > 500, `only ${items.length} feed items`);
});

check('REAL: every item id is unique (this was 12 repeated rows before)', () => {
  const ids = items.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length, `${ids.length - new Set(ids).size} repeated`);
});

check('REAL: ids are unique even ignoring case and surrounding spaces', () => {
  const ids = items.map((i) => i.id.trim().toLowerCase());
  assert.equal(new Set(ids).size, ids.length);
});

check('REAL: every id is 1 to 50 characters', () => {
  for (const i of items) assert.ok(i.id.length >= 1 && i.id.length <= 50, i.id);
});

check('REAL: the catalogue really does share article numbers (the cause), and the feed splits them', () => {
  assert.ok(ambiguous.size > 0);
  for (const p of shop) {
    const inFeed = items.find((i) => i.link.endsWith(`/product/${p.urlSlug}`));
    if (!inFeed) continue;
    if (ambiguous.has(p.id)) assert.notEqual(inFeed.id, p.id, `${p.id} kept its shared id`);
    else assert.equal(inFeed.id, p.id, `${p.id} changed although it was unique`);
  }
});

check('REAL: a product keeps its id when its twin is hidden', () => {
  const twins = shop.filter((p) => ambiguous.has(p.id));
  assert.ok(twins.length >= 2);
  const full = feed.buildFeed(shop, ambiguous).items.map((i) => i.id);
  const fewer = feed.buildFeed(shop.filter((p) => p !== twins[0]), ambiguous).items.map((i) => i.id);
  assert.ok(fewer.every((id) => full.includes(id)));
});

check('REAL: no item has the shop name as brand', () => {
  for (const i of items) assert.notEqual((i.brand ?? '').toLowerCase(), SITE_CONFIG.name.toLowerCase());
  assert.ok(!xml.toLowerCase().includes(`<g:brand>${SITE_CONFIG.name.toLowerCase()}`));
});

check('REAL: every brand comes from the product\'s own manufacturer field', () => {
  const byLink = new Map(shop.map((p) => [`${SITE_CONFIG.domain}/product/${p.urlSlug}`, p]));
  for (const i of items) {
    const p = byLink.get(i.link);
    assert.equal(i.brand, p.manufacturer?.trim() || null, i.id);
  }
});

check('REAL: identifier_exists "no" appears only on items without a brand', () => {
  for (const i of items) {
    if (i.identifierExists === 'no') assert.equal(i.brand, null, i.id);
    if (i.brand) assert.equal(i.identifierExists, null, i.id);
  }
});

check('REAL: no gtin and no mpn anywhere in the XML', () => {
  assert.ok(!/<g:(gtin|mpn)>/.test(xml));
});

check('REAL: every item is a car owner product with a price and a clean photo', () => {
  const byLink = new Map(shop.map((p) => [`${SITE_CONFIG.domain}/product/${p.urlSlug}`, p]));
  for (const i of items) {
    const p = byLink.get(i.link);
    assert.ok(isConsumerProduct(p), `${i.id} is workshop stock`);
    assert.ok(p.price > 0 && p.image && p.cleanPhoto !== false, i.id);
  }
});

check('REAL: the XML has as many items as the build and every required tag', () => {
  assert.equal((xml.match(/<item>/g) ?? []).length, items.length);
  for (const t of ['id', 'image_link', 'availability', 'condition']) {
    assert.equal((xml.match(new RegExp(`<g:${t}>`, 'g')) ?? []).length, items.length, t);
  }
  // <g:price> is also inside <g:shipping>: one for the item, one each for its postage to NL and BE.
  assert.equal((xml.match(/<g:price>/g) ?? []).length, items.length * 3);
  assert.equal((xml.match(/<title>/g) ?? []).length, items.length + 1); // + the channel title
});

check('REAL: no price is zero or negative and every link points at the shop', () => {
  for (const i of items) {
    assert.ok(Number.parseFloat(i.price) > 0, i.id);
    assert.ok(i.link.startsWith(SITE_CONFIG.domain), i.link);
  }
});

const withBrand = items.filter((i) => i.brand).length;
console.log(
  `feed: ${items.length} items (${withBrand} with a brand, ${items.length - withBrand} without), ` +
    `${ambiguous.size} shared article numbers split, left out: ${JSON.stringify(skipped)}`,
);

if (failures.length) {
  console.error(`FAILED ${failures.length} of ${passed + failures.length}:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`OK: ${passed} checks passed`);
