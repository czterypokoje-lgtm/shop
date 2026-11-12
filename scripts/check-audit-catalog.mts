/* eslint-disable @typescript-eslint/ban-ts-comment, @typescript-eslint/no-explicit-any */
// @ts-nocheck — a Node script (imports .mts next to it); run, not compiled.
// node scripts/check-audit-catalog.mts      (Node 24+)
//
// Self-check for scripts/audit-catalog.mts: every rule on a small hand-made product,
// a clean product that must stay silent, and hostile data. No network, no files written.
import assert from 'node:assert/strict';

const { auditProduct, auditCatalog, buildContext, foreignLanguage, makesInTitle, summarize, RULES, T } = await import('./audit-catalog.mts');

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

const clean = () => ({
  slug: 'afstandsbediening-voor-fiat-3-knoppen-x1',
  urlSlug: 'afstandsbediening-voor-fiat-3-knoppen-x1',
  articleCode: 'X1',
  category: 'afstandsbedieningen',
  audience: 'public',
  titleNl: 'Autosleutel met afstandsbediening geschikt voor Fiat Panda – 3 knoppen – 433 MHz (X1)',
  title: 'Funkschlüssel kompatibel für Fiat - FIR121',
  excerpt: '3 Tasten Funkschlüssel kompatibel für Fiat 433MHz',
  descriptionNl: '<p>Autosleutel met drie knoppen op 433 MHz voor de Fiat Panda van 2003 tot 2012. Wordt op uw auto geprogrammeerd.</p>',
  metaDescriptionNl: 'Autosleutel voor de Fiat Panda. 3 knoppen, 433 MHz, geschikt voor 2003 tot 2012.',
  makes: ['Fiat'],
  fitment: [{ make: 'Fiat', model: 'Panda', from: 2003, to: 2012 }],
  image: '/images/products/a.webp',
  images: ['/images/products/a.webp', '/images/products/b.webp'],
  cleanPhoto: true,
  buttons: 3,
  frequency: '433 MHz',
  chip: 'ID46',
  price: 59.95,
  costPrice: 20,
  inStock: true,
  specs: [['Aantal knoppen', '3']],
});
const ctxFor = (p: any, over: any = {}) => ({ ...buildContext([p, ...(over.others ?? [])], () => true), isConsumer: true, year: 2026, ...over });
const rulesOf = (p: any, over: any = {}) => auditProduct(p, ctxFor(p, over)).map((f) => f.rule);
const has = (p: any, rule: string, over: any = {}) => assert.ok(rulesOf(p, over).includes(rule), `${rule} missing in ${rulesOf(p, over)}`);
const lacks = (p: any, rule: string, over: any = {}) => assert.ok(!rulesOf(p, over).includes(rule), `${rule} should not fire`);
const mod = (patch: any) => ({ ...clean(), ...patch });

/* ── clean product ────────────────────────────────────────────────────── */

check('clean product has zero findings', () => assert.deepEqual(auditProduct(clean(), ctxFor(clean())), []));
check('every rule has severity and a Turkish line', () => {
  for (const [id, [sev, text]] of Object.entries(RULES)) assert.ok(['blocker', 'high', 'medium', 'low'].includes(sev) && text.length > 10, id);
});

/* ── photos ───────────────────────────────────────────────────────────── */

check('photo-none: no image and no images', () => has(mod({ image: null, images: [] }), 'photo-none'));
check('photo-none: not also reported as single', () => lacks(mod({ image: null, images: [] }), 'photo-single'));
check('photo-single: exactly one photo', () => has(mod({ images: ['/images/products/a.webp'] }), 'photo-single'));
check('photo-single: two photos are fine', () => lacks(clean(), 'photo-single'));
check('photo-not-clean: cleanPhoto false with a photo', () => has(mod({ cleanPhoto: false }), 'photo-not-clean'));
check('photo-not-clean: undefined is not flagged', () => lacks(mod({ cleanPhoto: undefined }), 'photo-not-clean'));
check('photo-shared: same file on a product of another make', () => {
  const other = mod({ slug: 'o', makes: ['Opel'] });
  has(clean(), 'photo-shared', { others: [other] });
});
check('photo-shared: variants of the same make are fine', () => {
  const variant = mod({ slug: 'v', makes: ['Fiat', 'Lancia'] });
  lacks(clean(), 'photo-shared', { others: [variant] });
});

/* ── text ─────────────────────────────────────────────────────────────── */

check('desc-none: empty description', () => has(mod({ descriptionNl: '' }), 'desc-none'));
check('desc-none: only html tags counts as empty', () => has(mod({ descriptionNl: '<p> </p>' }), 'desc-none'));
check('desc-short: below threshold', () => has(mod({ descriptionNl: '<p>Autosleutel voor Fiat.</p>' }), 'desc-short'));
check('desc-short: threshold is the one in T', () => lacks(mod({ descriptionNl: 'x'.repeat(T.shortDescription) }), 'desc-short'));
check('lang-de: German title', () => has(mod({ titleNl: 'Funkschlüssel kompatibel für Nissan mit 3 Tasten' }), 'lang-de'));
check('lang-de: German description', () => has(mod({ descriptionNl: '<p>Der Schlüssel passt für das Auto und die Fernbedienung, mit Gehäuse.</p>' }), 'lang-de'));
check('lang-en: English meta description', () => has(mod({ metaDescriptionNl: 'Remote key with the shell and the battery for your car' }), 'lang-en'));
check('lang-de: German supplier note', () => has(mod({ supplierNote: ['Der Schlüssel ist nicht für das Modell geeignet und die Batterie fehlt'] }), 'lang-de'));
check('lang: Dutch with "smart key" is not English', () => assert.equal(foreignLanguage('Smart key voor de Fiat met afstandsbediening en keyless'), null));
check('lang: a German excerpt is not judged (not shown to customers)', () => lacks(mod({ excerpt: 'Funkschlüssel für das Auto und der Schlüssel mit Gehäuse' }), 'lang-de'));
check('title-weak: only a code', () => has(mod({ titleNl: 'FIR121-A' }), 'title-weak'));
check('title-weak: shorter than 15', () => has(mod({ titleNl: 'Fiat sleutel' }), 'title-weak'));
check('title-duplicate: two products one title', () => {
  const twin = mod({ slug: 'twin' });
  has(clean(), 'title-duplicate', { others: [twin] });
});
check('meta-missing: empty meta description', () => has(mod({ metaDescriptionNl: '' }), 'meta-missing'));
check('meta-short: a few words', () => has(mod({ metaDescriptionNl: 'Sleutel Fiat' }), 'meta-short'));

/* ── fit data ─────────────────────────────────────────────────────────── */

check('fit-none: consumer product with a make only', () => has(mod({ fitment: [] }), 'fit-none'));
check('fit-none: a battery needs no car', () => lacks(mod({ category: 'batterijen', fitment: [], makes: [] }), 'fit-none'));
check('fit-none: not asked of workshop stock', () => lacks(mod({ fitment: [] }), 'fit-none', { isConsumer: false }));
check('fit-no-model: row without a model', () => has(mod({ fitment: [{ make: 'Fiat', model: '', from: 2003, to: 2012 }] }), 'fit-no-model'));
check('fit-never-confirmable: 0 and 9999', () => has(mod({ fitment: [{ make: 'Fiat', model: 'Panda', from: 0, to: 9999 }] }), 'fit-never-confirmable'));
check('fit-never-confirmable: only a first year', () => has(mod({ fitment: [{ make: 'Fiat', model: 'Panda', from: 2003, to: 9999 }] }), 'fit-never-confirmable'));
check('fit-never-confirmable: one good row is enough', () => lacks(mod({ fitment: [{ make: 'Fiat', model: 'Panda', from: 2003, to: 2012 }, { make: 'Fiat', model: 'Punto', from: 0, to: 9999 }] }), 'fit-never-confirmable'));
check('fit-years-reversed: from after to', () => has(mod({ fitment: [{ make: 'Fiat', model: 'Panda', from: 2012, to: 2003 }] }), 'fit-years-reversed'));
check('fit-years-range: 1975 and next-year limit', () => {
  has(mod({ fitment: [{ make: 'Fiat', model: 'Panda', from: 1975, to: 1990 }] }), 'fit-years-range');
  has(mod({ fitment: [{ make: 'Fiat', model: 'Panda', from: 2020, to: 2031 }] }), 'fit-years-range');
  lacks(mod({ fitment: [{ make: 'Fiat', model: 'Panda', from: 2020, to: 2027 }] }), 'fit-years-range');
});
check('make-fit-mismatch: make never in fitment', () => has(mod({ makes: ['Fiat', 'Lancia'] }), 'make-fit-mismatch'));
check('make-fit-mismatch: fitment make not in makes', () => has(mod({ makes: ['Fiat'], fitment: [{ make: 'Opel', model: 'Corsa', from: 2000, to: 2010 }] }), 'make-fit-mismatch'));
check('make-fit-mismatch: Škoda and Skoda are one make', () => lacks(mod({ makes: ['Škoda'], fitment: [{ make: 'Skoda', model: 'Fabia', from: 2000, to: 2010 }] }), 'make-fit-mismatch'));

/* ── contradictions ───────────────────────────────────────────────────── */

check('buttons-contradiction: supplier text says 2, field 3', () => has(mod({ excerpt: '2 Tasten Funkschlüssel kompatibel für Fiat' }), 'buttons-contradiction'));
check('buttons-contradiction: title says 4, field empty', () => has(mod({ titleNl: 'Autosleutel geschikt voor Fiat Panda – 4 knoppen', buttons: null }), 'buttons-contradiction'));
check('buttons-contradiction: "4+1 Tasten" is not "1 Tasten"', () => lacks(mod({ buttons: 4, titleNl: 'Autosleutel geschikt voor Fiat Panda – 4 knoppen', excerpt: '4+1 Tasten Funkschlüssel' }), 'buttons-contradiction'));
check('buttons-contradiction: "3 + 1 Tasten" with spaces', () => lacks(mod({ excerpt: '3 + 1 Tasten Funkschlüssel' }), 'buttons-contradiction'));
check('buttons-contradiction: 3+1 in the specs equals four', () => lacks(mod({ buttons: 3, excerpt: '4 Tasten Funkschlüssel', specs: [['Aantal knoppen', '3+1']] }), 'buttons-contradiction'));
check('frequency-contradiction: title 868, field 433', () => has(mod({ titleNl: 'Autosleutel geschikt voor Fiat Panda – 3 knoppen – 868 MHz' }), 'frequency-contradiction'));
check('frequency-contradiction: 433,92 matches 433', () => lacks(mod({ frequency: '433,92 MHz' }), 'frequency-contradiction'));
check('frequency-contradiction: "315 / 433 MHz" field covers both', () => lacks(mod({ frequency: '315 / 433 MHz', titleNl: 'Autosleutel geschikt voor Fiat Panda – 3 knoppen – 315 MHz' }), 'frequency-contradiction'));
check('smartkey-category: title says keyless, category remote', () => has(mod({ titleNl: 'Smart key (keyless) geschikt voor Fiat Panda – 3 knoppen' }), 'smartkey-category'));
check('smartkey-category: category smart-keys, title never says it', () => has(mod({ category: 'smart-keys' }), 'smartkey-category'));
check('smartkey-category: a "smart key behuizing" is a shell', () => lacks(mod({ category: 'behuizingen', titleNl: 'Smart key behuizing geschikt voor Fiat Panda', chip: null, frequency: null }), 'smartkey-category'));
check('title-make-missing: title names a make that is not in makes', () => {
  const opel = mod({ slug: 'o', makes: ['Opel'], image: '/o.webp' });
  has(mod({ titleNl: 'Autosleutel geschikt voor Fiat en Opel – 3 knoppen – 433 MHz' }), 'title-make-missing', { others: [opel] });
});
check('title-make-missing: "Land Rover" is not "Rover"', () => {
  const rover = mod({ slug: 'r', makes: ['Rover'], image: '/r.webp' });
  const p = mod({ makes: ['Land Rover'], fitment: [{ make: 'Land Rover', model: 'Discovery', from: 2000, to: 2010 }], titleNl: 'Autosleutel geschikt voor Land Rover Discovery – 3 knoppen – 433 MHz' });
  lacks(p, 'title-make-missing', { others: [rover, mod({ slug: 'l', makes: ['Land Rover'], image: '/l.webp' })] });
});
check('makesInTitle: whole words only', () => assert.deepEqual(makesInTitle('Autosleutel voor Opelite', ['Opel']), []));
check('smartkey-too-old: fitment ends before 2005', () => has(mod({ category: 'smart-keys', titleNl: 'Smart key (keyless) geschikt voor Fiat Panda', fitment: [{ make: 'Fiat', model: 'Panda', from: 1999, to: 2004 }] }), 'smartkey-too-old'));
check('smartkey-too-old: a 2008 smart key is fine', () => lacks(mod({ category: 'smart-keys', titleNl: 'Smart key (keyless) geschikt voor Fiat Panda', fitment: [{ make: 'Fiat', model: 'Panda', from: 2008, to: 2014 }] }), 'smartkey-too-old'));
check('shell-has-electronics: shell with frequency', () => has(mod({ category: 'behuizingen', titleNl: 'Sleutelbehuizing geschikt voor Fiat Panda – 3 knoppen', chip: null }), 'shell-has-electronics'));
check('shell-has-electronics: clean shell is fine', () => lacks(mod({ category: 'behuizingen', titleNl: 'Sleutelbehuizing geschikt voor Fiat Panda – 3 knoppen', chip: null, frequency: null }), 'shell-has-electronics'));
check('workshop-shown-public: workshop article, public, names a make', () => {
  const p = mod({ category: 'accessoires', titleNl: 'OBDSTAR accessoire voor Fiat (FBS3 Kit)', audience: 'public' });
  has(p, 'workshop-shown-public', { isConsumer: false });
});
check('workshop-shown-public: consumer products are not asked', () => lacks(clean(), 'workshop-shown-public'));

/* ── price and stock ──────────────────────────────────────────────────── */

check('price-missing: null price', () => has(mod({ price: null }), 'price-missing'));
check('price-missing: zero price', () => has(mod({ price: 0 }), 'price-missing'));
check('stock-no-price: in stock without a price', () => has(mod({ price: null, inStock: true }), 'stock-no-price'));
check('stock-no-price: out of stock without a price is not a blocker', () => lacks(mod({ price: null, inStock: false }), 'stock-no-price'));
check('price-below-cost: price under cost', () => has(mod({ price: 15, costPrice: 20 }), 'price-below-cost'));
check('margin-low: under 10% without VAT', () => has(mod({ price: 29, costPrice: 22 }), 'margin-low'));
check('margin-low: no cost, no judgement', () => lacks(mod({ costPrice: null }), 'margin-low'));
check('price-high: over 400 euro for a consumer product', () => has(mod({ price: 594, costPrice: 300 }), 'price-high'));
check('price-high: not for workshop stock', () => lacks(mod({ price: 594, costPrice: 300 }), 'price-high', { isConsumer: false }));

/* ── hostile data ─────────────────────────────────────────────────────── */

check('hostile: empty object does not throw', () => assert.ok(Array.isArray(auditProduct({}, ctxFor({})))));
check('hostile: null and undefined products', () => {
  assert.deepEqual(auditProduct(null, ctxFor({})), []);
  assert.deepEqual(auditProduct(undefined, ctxFor({})), []);
});
check('hostile: wrong types everywhere', () => {
  const bad: any = { titleNl: 42, descriptionNl: {}, metaDescriptionNl: [], makes: 'Fiat', fitment: 'x', images: 7, image: 3, price: '59', costPrice: 'abc', buttons: '3', frequency: 433, specs: 'no', supplierNote: 'one line', category: 5, cleanPhoto: 'false' };
  const got = auditProduct(bad, ctxFor(bad));
  assert.ok(got.some((f) => f.rule === 'photo-none') && got.some((f) => f.rule === 'price-missing'));
});
check('hostile: fitment rows that are null or have string years', () => {
  const p = mod({ fitment: [null, 'x', { make: 'Fiat', model: 'Panda', from: '2003', to: '2012' }, {}] });
  assert.ok(rulesOf(p).includes('fit-never-confirmable'));
});
check('hostile: NaN and Infinity prices', () => {
  has(mod({ price: NaN }), 'price-missing');
  lacks(mod({ price: Infinity, costPrice: Infinity }), 'price-below-cost');
});
check('hostile: empty arrays', () => assert.ok(rulesOf(mod({ makes: [], fitment: [], images: [], image: '' })).includes('photo-none')));

/* ── whole-catalogue behaviour ────────────────────────────────────────── */

check('catalogue: a rule on more than 60% of consumers is systemic', () => {
  const list = Array.from({ length: 10 }, (_, i) => mod({ slug: `s${i}`, titleNl: `Autosleutel met afstandsbediening geschikt voor Fiat Panda ${i} – 3 knoppen`, image: `/i${i}.webp`, images: [`/i${i}.webp`] }));
  const audit = auditCatalog(list, () => true);
  assert.ok(audit.systemic.has('photo-single'));
});
check('catalogue: summary counts ready products and skips systemic rules', () => {
  const list = Array.from({ length: 4 }, (_, i) => mod({ slug: `s${i}`, titleNl: `Autosleutel met afstandsbediening geschikt voor Fiat Panda ${i} – 3 knoppen`, image: `/i${i}.webp`, images: [`/i${i}.webp`] }));
  const s = summarize(auditCatalog(list, () => true), '2026-01-01T00:00:00Z');
  assert.equal(s.product_count, 4);
  assert.equal(s.ready_count, 4);
});
check('catalogue: fix-first has in-stock products with one or two findings, fewest first', () => {
  const good = Array.from({ length: 6 }, (_, i) => mod({ slug: `g${i}`, titleNl: `Autosleutel met afstandsbediening geschikt voor Fiat Panda ${i} – 3 knoppen`, image: `/g${i}.webp`, images: [`/g${i}.webp`, `/h${i}.webp`] }));
  const one = mod({ slug: 'one', titleNl: 'Autosleutel met afstandsbediening geschikt voor Fiat Panda ONE – 3 knoppen', image: '/one.webp', images: ['/one.webp', '/two.webp'], metaDescriptionNl: 'Fiat' });
  const two = mod({ slug: 'two', titleNl: 'Autosleutel met afstandsbediening geschikt voor Fiat Panda TWO – 3 knoppen', image: '/t.webp', images: ['/t.webp', '/u.webp'], metaDescriptionNl: 'Fiat', descriptionNl: '<p>Kort.</p>' });
  const s = summarize(auditCatalog([...good, two, one], () => true), 'x');
  assert.deepEqual(s.fix_first.map((f) => f.slug), ['one', 'two']);
});
check('catalogue: a blocker lands in hide-or-fix, not in fix-first', () => {
  const bad = mod({ slug: 'bad', price: 15, costPrice: 20 });
  const s = summarize(auditCatalog([bad, mod({ slug: 'ok', image: '/ok.webp', images: ['/ok.webp', '/ok2.webp'], titleNl: 'Autosleutel met afstandsbediening geschikt voor Fiat Panda OK – 3 knoppen' })], () => true), 'x');
  assert.deepEqual(s.hide_or_fix.map((f) => f.slug), ['bad']);
  assert.ok(!s.fix_first.some((f) => f.slug === 'bad'));
});
check('catalogue: workshop products are counted apart', () => {
  const s = summarize(auditCatalog([mod({ slug: 'w' }), clean()], (p) => p.slug !== 'w'), 'x');
  assert.equal(s.workshop_count, 1);
  assert.equal(s.consumer_count, 1);
});
check('catalogue: junk entries in the list are skipped', () => {
  const s = summarize(auditCatalog([null, 'x', clean()], () => true), 'x');
  assert.equal(s.product_count, 1);
});

if (failures.length) {
  console.error(failures.join('\n'));
  console.error(`FAILED: ${failures.length} of ${passed + failures.length} checks`);
  process.exit(1);
}
console.log(`OK: ${passed} checks passed`);
