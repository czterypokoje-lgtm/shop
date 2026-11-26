/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck — a Node script (node:module hooks, .ts imports the app's tsconfig does not model); run, not compiled.
// node scripts/check-marketing.mts      (Node 24+; older: node --experimental-strip-types ...)
//
// Self-check for e-mail marketing (src/lib/marketing/*): consent, the signed
// unsubscribe link, the suppression list, the three flows' stop conditions and
// the on/off switch. Fixtures, a fake database and a fake mailer only: fetch is
// replaced by a function that throws, so a network call fails the run.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

assert.ok(!process.env.RESEND_API_KEY, 'run with RESEND_API_KEY unset — this must never be able to send real mail');
globalThis.fetch = () => { throw new Error('check-marketing must not make network calls'); };

/* "@/..." alias, extensionless imports, and two stand-ins: server-only (a marker
   that throws outside React's server build) and the database client. */
const FAKE_REVIEWS = 'data:text/javascript,export const reviewsDb = () => globalThis.__marketingDb ?? null;';
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') return { url: 'data:text/javascript,export {}', shortCircuit: true };
    if (specifier === '@/lib/reviews') return { url: FAKE_REVIEWS, shortCircuit: true };
    const withExt = (s: string) => (/\.(ts|tsx|mts|js|mjs|jsx|json)$/.test(s) ? s : `${s}.ts`);
    if (specifier.startsWith('@/')) return nextResolve(new URL(`../src/${withExt(specifier.slice(2))}`, import.meta.url).href, context);
    if (specifier.startsWith('./') && context.parentURL?.includes('/src/')) return nextResolve(withExt(specifier), context);
    return nextResolve(specifier, context);
  },
});

const consent = await import('../src/lib/marketing/consent.ts');
const tok = await import('../src/lib/marketing/unsubscribeToken.ts');
const flows = await import('../src/lib/marketing/flows.ts');
const runner = await import('../src/lib/marketing/runner.ts');
const svix = await import('../src/lib/marketing/svix.ts');
const store = await import('../src/lib/marketing/store.ts');

let passed = 0;
const failures: string[] = [];
async function check(name: string, fn: () => unknown | Promise<unknown>) {
  try {
    await fn();
    passed += 1;
  } catch (e) {
    failures.push(`${name}: ${(e as Error).message.split('\n')[0]}`);
  }
}
const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

/* ── fixtures ─────────────────────────────────────────────────────────── */

const SECRET = 'check-secret-0123456789abcdef';
const NOW = new Date('2026-11-12T09:00:00Z');
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const KEY = { slug: 'k', title: 'Afstandsbediening voor Volkswagen 3 knoppen', quantity: 1 };
const HOUSING = { slug: 'h', title: 'Sleutelbehuizing voor Peugeot en Opel', quantity: 1 };
const categoryOf = (s: string) => ({ k: 'afstandsbedieningen', h: 'behuizingen' })[s] ?? null;
const opts = (over = {}) => ({ categoryOf, linkSecret: SECRET, reviewUrl: (o: string) => `https://shop.test/review/${o}/t`, resumeUrl: (o: string) => `https://shop.test/bestelling/${o}/t/hervatten`, siteUrl: 'https://shop.test', ...over });

const order = (over = {}) => ({
  id: id(1), order_number: 'AS24-26-TEST01', status: 'delivered', email: 'anna@example.com', name: 'Anna de Vries',
  items: [KEY], created_at: '2026-11-01T10:00:00Z', paid_at: '2026-11-01T10:00:00Z',
  shipped_at: '2026-11-03T10:00:00Z', delivered_at: '2026-11-05T10:00:00Z',
  return_requested_at: null, refunded_at: null, consent_marketing: true, consent_at: '2026-11-01T10:00:00Z', ...over,
});
const lead = (over = {}) => ({
  id: id(101), created_at: '2026-11-09T08:00:00Z', name: 'Pieter Willems', email: 'pieter@example.com',
  brand: 'Volkswagen', model: 'Golf', status: 'new', quoted_price: 189, retracted_at: null, consent_marketing: true, ...over,
});
const snap = (over = {}) => ({ now: NOW, orders: [], leads: [], reviewedOrderIds: [], suppressions: [], sends: [], ...over });
const plan = (s, o = {}) => flows.planMarketing(snap(s), opts(o));
const decision = (s, flow, o = {}) => plan(s, o).find((d) => d.flow === flow);
const sentTo = (decisions) => decisions.filter((d) => d.status === 'send').map((d) => d.email);

/* ── 1. consent never defaults to yes ─────────────────────────────────── */

await check('consent: only a literal true counts; missing, "on", "true", 1, "yes", null are no consent', () => {
  for (const v of [undefined, null, false, 'on', 'true', 'yes', 1, {}, [], 'false']) {
    assert.equal(consent.marketingConsentGiven(v), false, String(v));
    assert.equal(consent.consentColumns(v, '1.2.3.4', NOW), null, String(v));
  }
  assert.equal(consent.marketingConsentGiven(true), true);
});
await check('consent: a ticked box stores who-when-which-wording, as the CRM does for leads', () => {
  const c = consent.consentColumns(true, '2a02:a420::1', NOW);
  assert.deepEqual(c, { consent_marketing: true, consent_at: NOW.toISOString(), consent_text_version: consent.MARKETING_CONSENT_VERSION, consent_ip: '2a02:a420::1' });
  assert.equal(consent.consentColumns(true, 'unknown', NOW).consent_ip, null, 'a non-IP never reaches the inet column');
});
await check('consent: the checkout checkbox is unticked, optional and shows the versioned wording', () => {
  const form = src('src/components/webshop/CheckoutForm.tsx');
  const input = form.match(/<input[^>]*name="marketingConsent"[^>]*>/)?.[0] ?? '';
  assert.ok(input, 'checkbox present');
  assert.doesNotMatch(input, /checked|required/i);
  assert.match(form, /\{MARKETING_CONSENT_TEXT\}/);
  assert.match(form, /marketingConsent: fd\.get\('marketingConsent'\) === 'yes'/);
  assert.match(consent.MARKETING_CONSENT_TEXT, /^Ja, mail mij/);
  assert.match(consent.MARKETING_CONSENT_TEXT, /Afmelden kan altijd/);
});
await check('consent: the checkout route stores it only through consentColumns, after the order exists', () => {
  const route = src('src/app/api/checkout/route.ts');
  assert.match(route, /recordOrderConsent\(order\.id, consentColumns\(body\.marketingConsent,/);
  assert.doesNotMatch(route, /consent_marketing:\s*true/);
});
await check('consent: the SQL default is false and the file is safe to run twice', () => {
  const sql = src('supabase/0081_marketing_consent.sql');
  assert.match(sql, /consent_marketing\s+boolean not null default false/);
  for (const line of sql.split('\n').filter((l) => /^\s*(alter table .* add column|create (table|index))/i.test(l))) {
    assert.match(line, /if not exists/i, line);
  }
  assert.doesNotMatch(sql, /\b(drop table|delete from|truncate|drop column)\b/i);
});
await check('consent: an order without it never gets any mail, on any day of the year', () => {
  const o = order({ consent_marketing: false, items: [KEY, HOUSING] });
  for (let day = 0; day < 400; day += 1) {
    const now = new Date(Date.parse('2026-11-01T09:00:00Z') + day * 86400000);
    assert.deepEqual(sentTo(flows.planMarketing(snap({ now, orders: [o] }), opts())), [], `day ${day}`);
  }
});
await check('consent: before the SQL has run (no consent column at all) nobody qualifies', () => {
  const o = order();
  delete o.consent_marketing;
  assert.equal(decision({ orders: [o] }, 'review_request').reason, 'no_consent');
});

/* ── 2. an unsubscribed address is never selected ─────────────────────── */

for (const reason of ['unsubscribed', 'complained', 'bounced']) {
  await check(`suppression (${reason}): never selected by any flow, on any day, whatever the case of the address`, () => {
    const orders = [order({ email: 'Anna@Example.COM', items: [KEY, HOUSING] })];
    const leads = [lead({ email: ' ANNA@example.com ' })];
    const suppressions = [{ email: 'anna@example.com', reason, created_at: '2026-01-01T00:00:00Z' }];
    for (let day = 0; day < 400; day += 1) {
      const now = new Date(Date.parse('2026-11-01T09:00:00Z') + day * 86400000);
      assert.deepEqual(sentTo(flows.planMarketing(snap({ now, orders, leads, suppressions }), opts())), [], `day ${day}`);
    }
    assert.equal(decision({ orders, suppressions }, 'review_request').reason, reason);
  });
}
await check('suppression: a later order with the box ticked again does not lift it', () => {
  const suppressions = [{ email: 'anna@example.com', reason: 'unsubscribed', created_at: '2026-10-01T00:00:00Z' }];
  const fresh = order({ id: id(2), consent_at: '2026-11-01T10:00:00Z' });
  assert.equal(decision({ orders: [fresh], suppressions }, 'review_request').reason, 'unsubscribed');
});

/* ── 3. a signed link cannot be forged or reused for another address ──── */

const refA = { kind: 'o', id: id(1) };
const refB = { kind: 'o', id: id(2) };
await check('link: a genuine token verifies; the same address in another case verifies too', () => {
  const t = tok.unsubscribeToken(SECRET, refA, 'anna@example.com');
  assert.ok(t && t.length === 32);
  assert.ok(tok.unsubscribeTokenValid(SECRET, refA, 'anna@example.com', t));
  assert.ok(tok.unsubscribeTokenValid(SECRET, refA, ' Anna@Example.com', t));
});
await check('link: not valid for another address, another order, a lead with the same id, or another secret', () => {
  const t = tok.unsubscribeToken(SECRET, refA, 'anna@example.com');
  assert.equal(tok.unsubscribeTokenValid(SECRET, refA, 'bram@example.com', t), false);
  assert.equal(tok.unsubscribeTokenValid(SECRET, refB, 'anna@example.com', t), false);
  assert.equal(tok.unsubscribeTokenValid(SECRET, { kind: 'l', id: id(1) }, 'anna@example.com', t), false);
  assert.equal(tok.unsubscribeTokenValid('another-secret-0123456789', refA, 'anna@example.com', t), false);
});
await check('link: tampered, truncated, empty or non-string tokens fail; no or short secret makes no token', () => {
  const t = tok.unsubscribeToken(SECRET, refA, 'anna@example.com');
  const flipped = (t[0] === 'A' ? 'B' : 'A') + t.slice(1);
  for (const bad of [flipped, t.slice(0, 31), `${t}x`, '', undefined, null, 123]) {
    assert.equal(tok.unsubscribeTokenValid(SECRET, refA, 'anna@example.com', bad), false, String(bad));
  }
  assert.equal(tok.unsubscribeToken('', refA, 'anna@example.com'), null);
  assert.equal(tok.unsubscribeToken('short', refA, 'anna@example.com'), null);
  assert.equal(tok.unsubscribeTokenValid('', refA, 'anna@example.com', t), false);
});
await check('link: refs parse only as o-/l- plus a uuid; the URL carries no address', () => {
  assert.deepEqual(tok.parseRef(`o-${id(1).toUpperCase()}`), { kind: 'o', id: id(1) });
  assert.deepEqual(tok.parseRef(`l-${id(7)}`), { kind: 'l', id: id(7) });
  for (const bad of ['', 'o-', `x-${id(1)}`, 'o-123', `o-${id(1)}/../x`, 'o-anna@example.com']) assert.equal(tok.parseRef(bad), null, bad);
  const d = decision({ orders: [order()] }, 'review_request');
  assert.doesNotMatch(d.mail.unsubscribeUrl, /anna|example\.com|%40/);
  assert.match(d.mail.unsubscribeUrl, new RegExp(`^https://shop\\.test/afmelden/o-${id(1)}/[A-Za-z0-9_-]{32}$`));
});

/* The real unsubscribe() against an in-memory database. */
function fakeDb(tables) {
  const writes = [];
  const from = (table) => {
    const filters = [];
    let op = 'select';
    let values = null;
    const rows = () => (tables[table] ??= []);
    const match = () => rows().filter((r) => filters.every((f) => f(r)));
    const api = {
      select: () => api,
      eq: (col, v) => (filters.push((r) => r[col] === v), api),
      ilike: (col, pat) => (filters.push((r) => String(r[col]).toLowerCase() === pat.replace(/\\(.)/g, '$1').toLowerCase()), api),
      update: (v) => ((op = 'update'), (values = v), api),
      upsert: (list, o) => {
        for (const row of list) {
          const exists = rows().some((r) => r[o.onConflict] === row[o.onConflict]);
          if (!exists) rows().push({ ...row, created_at: NOW.toISOString() });
          writes.push({ table, op: 'upsert', row });
        }
        return Promise.resolve({ data: null, error: null });
      },
      maybeSingle: () => Promise.resolve({ data: match()[0] ?? null, error: null }),
      then: (resolve, reject) => {
        if (op === 'update') {
          for (const r of match()) { Object.assign(r, values); writes.push({ table, op: 'update', id: r.id, values }); }
        }
        return Promise.resolve({ data: op === 'select' ? match() : null, error: null }).then(resolve, reject);
      },
    };
    return api;
  };
  return { from, writes, tables };
}

await check('unsubscribe(): a genuine link suppresses that address and switches its consent off everywhere', async () => {
  process.env.MARKETING_LINK_SECRET = SECRET;
  const db = fakeDb({
    orders: [
      { id: id(1), email: 'Anna@Example.com', consent_marketing: true },
      { id: id(2), email: 'anna@example.com', consent_marketing: true },
      { id: id(3), email: 'bram@example.com', consent_marketing: true },
    ],
    leads: [{ id: id(101), email: 'ANNA@example.com', consent_marketing: true }, { id: id(102), email: 'annax@example.com', consent_marketing: true }],
    marketing_suppressions: [],
  });
  globalThis.__marketingDb = db;
  const r = await store.unsubscribe(`o-${id(1)}`, tok.unsubscribeToken(SECRET, refA, 'anna@example.com'));
  assert.deepEqual(r, { ok: true, email: 'anna@example.com', stored: true });
  assert.deepEqual(db.tables.marketing_suppressions.map((s) => [s.email, s.reason]), [['anna@example.com', 'unsubscribed']]);
  assert.deepEqual(db.tables.orders.map((o) => o.consent_marketing), [false, false, true], 'only Anna, all her orders');
  assert.deepEqual(db.tables.leads.map((l) => l.consent_marketing), [false, true], 'her lead off, a look-alike address untouched');
});
await check('unsubscribe(): a link made for one order cannot unsubscribe the address on another order', async () => {
  const db = fakeDb({ orders: [{ id: id(1), email: 'anna@example.com', consent_marketing: true }, { id: id(3), email: 'bram@example.com', consent_marketing: true }], leads: [], marketing_suppressions: [] });
  globalThis.__marketingDb = db;
  const annasToken = tok.unsubscribeToken(SECRET, refA, 'anna@example.com');
  assert.deepEqual(await store.unsubscribe(`o-${id(3)}`, annasToken), { ok: false });
  assert.deepEqual(await store.unsubscribe(`o-${id(1)}`, 'x'.repeat(32)), { ok: false });
  assert.deepEqual(await store.unsubscribe('o-not-a-uuid', annasToken), { ok: false });
  assert.deepEqual(await store.unsubscribe(`o-${id(9)}`, annasToken), { ok: false }, 'unknown order');
  assert.equal(db.writes.length, 0, 'nothing written');
});
await check('unsubscribe(): a complaint already on the list is never downgraded, and clicking twice is harmless', async () => {
  const db = fakeDb({ orders: [{ id: id(1), email: 'anna@example.com', consent_marketing: true }], leads: [], marketing_suppressions: [{ email: 'anna@example.com', reason: 'complained' }] });
  globalThis.__marketingDb = db;
  const t = tok.unsubscribeToken(SECRET, refA, 'anna@example.com');
  assert.equal((await store.unsubscribe(`o-${id(1)}`, t)).ok, true);
  assert.equal((await store.unsubscribe(`o-${id(1)}`, t)).ok, true);
  assert.deepEqual(db.tables.marketing_suppressions.map((s) => s.reason), ['complained']);
});
await check('unsubscribe(): without the secret configured no link works', async () => {
  delete process.env.MARKETING_LINK_SECRET;
  globalThis.__marketingDb = fakeDb({ orders: [{ id: id(1), email: 'anna@example.com' }], leads: [], marketing_suppressions: [] });
  assert.deepEqual(await store.unsubscribe(`o-${id(1)}`, tok.unsubscribeToken(SECRET, refA, 'anna@example.com')), { ok: false });
  process.env.MARKETING_LINK_SECRET = SECRET;
});
await check('maskEmail shows enough to recognise, not the whole address', () => {
  assert.equal(store.maskEmail('anna@example.com'), 'a***@example.com');
});

/* ── 4. each flow stops on each of its conditions ─────────────────────── */

await check('review_request: due 6 days after delivery (8 after shipping when delivery is unknown), then a 10-day window', () => {
  const at = (iso) => flows.planMarketing(snap({ now: new Date(iso), orders: [order()] }), opts()).find((d) => d.flow === 'review_request');
  assert.match(at('2026-11-11T09:00:00Z').reason, /^due_2026-11-11/);
  assert.equal(at('2026-11-11T10:00:00Z').status, 'send');
  assert.equal(at('2026-11-22T09:00:00Z').reason, 'window_passed');
  const noDelivery = order({ delivered_at: null });
  assert.equal(flows.planMarketing(snap({ now: new Date('2026-11-11T11:00:00Z'), orders: [noDelivery] }), opts()).find((d) => d.flow === 'review_request').status, 'send');
  assert.equal(decision({ orders: [order({ shipped_at: null, delivered_at: null, status: 'paid' })] }, 'review_request'), undefined, 'not shipped: no review request');
});
const reviewStops = [
  ['already_reviewed', { reviewedOrderIds: [id(1)] }, {}],
  ['no_consent', {}, { consent_marketing: false }],
  ['return_or_refund', {}, { return_requested_at: '2026-11-07T00:00:00Z' }],
  ['order_refunded', {}, { status: 'refunded', refunded_at: '2026-11-08T00:00:00Z' }],
  ['order_cancelled', {}, { status: 'cancelled' }],
];
for (const [reason, s, o] of reviewStops) {
  await check(`review_request stops: ${reason}`, () => {
    const d = decision({ orders: [order(o)], ...s }, 'review_request');
    assert.equal(d.status, 'skip');
    assert.equal(d.reason, reason);
  });
}
await check('review_request stops: already sent once (never a second time, also not after the window)', () => {
  const sends = [{ flow: 'review_request', ref: `o-${id(1)}`, email: 'anna@example.com', sent_at: '2026-11-11T09:00:00Z' }];
  assert.equal(decision({ orders: [order()], sends }, 'review_request').reason, 'already_sent');
});
await check('review_request stops: no review link (REVIEW_SECRET missing) means no mail', () => {
  assert.equal(decision({ orders: [order()] }, 'review_request', { reviewUrl: () => null }).reason, 'no_review_link');
});

const keyOrder = (over = {}) => order({ items: [KEY], delivered_at: '2026-10-10T10:00:00Z', shipped_at: '2026-10-08T10:00:00Z', created_at: '2026-10-06T10:00:00Z', ...over });
await check('spare_key: due 30 days after a car key arrived; a housing alone does not trigger it', () => {
  assert.equal(decision({ orders: [keyOrder()] }, 'spare_key').status, 'send');
  assert.equal(decision({ orders: [keyOrder({ items: [HOUSING] })] }, 'spare_key'), undefined);
  assert.equal(decision({ orders: [keyOrder({ items: [{ slug: 'unknown', title: 'x' }] })] }, 'spare_key'), undefined);
});
await check('spare_key stops: bought again after this order (same address, any case)', () => {
  const again = order({ id: id(2), email: 'ANNA@example.com', status: 'paid', created_at: '2026-10-20T10:00:00Z', items: [HOUSING], consent_marketing: false, shipped_at: null, delivered_at: null });
  assert.equal(decision({ orders: [keyOrder(), again] }, 'spare_key').reason, 'bought_again');
  const unpaid = { ...again, status: 'pending' };
  assert.equal(decision({ orders: [keyOrder(), unpaid] }, 'spare_key').status, 'send', 'an unpaid basket is not a purchase');
});
for (const [reason, s, o] of [
  ['unsubscribed', { suppressions: [{ email: 'anna@example.com', reason: 'unsubscribed', created_at: '2026-10-01' }] }, {}],
  ['complained', { suppressions: [{ email: 'anna@example.com', reason: 'complained', created_at: '2026-10-01' }] }, {}],
  ['no_consent', {}, { consent_marketing: false }],
  ['return_or_refund', {}, { refunded_at: '2026-10-12T00:00:00Z' }],
]) {
  await check(`spare_key stops: ${reason}`, () => assert.equal(decision({ orders: [keyOrder(o)], ...s }, 'spare_key').reason, reason));
}
await check('spare_key stops: already sent', () => {
  const sends = [{ flow: 'spare_key', ref: `o-${id(1)}`, email: 'anna@example.com', sent_at: '2026-11-10T09:00:00Z' }];
  assert.equal(decision({ orders: [keyOrder()], sends }, 'spare_key').reason, 'already_sent');
});

const housingOrder = (over = {}) => order({ items: [HOUSING], created_at: '2025-12-10T10:00:00Z', shipped_at: '2025-12-12T10:00:00Z', delivered_at: '2025-12-15T10:00:00Z', ...over });
await check('battery: due 330 days after a housing arrived; stops when bought again, unsubscribed or complained', () => {
  assert.equal(decision({ orders: [housingOrder()] }, 'battery').status, 'send');
  const again = order({ id: id(2), status: 'delivered', created_at: '2026-05-01T10:00:00Z', consent_marketing: false });
  assert.equal(decision({ orders: [housingOrder(), again] }, 'battery').reason, 'bought_again');
  for (const reason of ['unsubscribed', 'complained', 'bounced']) {
    assert.equal(decision({ orders: [housingOrder()], suppressions: [{ email: 'anna@example.com', reason, created_at: '2026-01-01' }] }, 'battery').reason, reason);
  }
});

/* ── unfinished checkout ──────────────────────────────────────────────── */

const abandoned = (over = {}) => order({ status: 'pending', paid_at: null, shipped_at: null, delivered_at: null, created_at: '2026-11-12T06:00:00Z', consent_marketing: true, ...over });
await check('abandoned_checkout: due 2 hours after an unpaid order with consent, 3-day window, no discount, resume link', () => {
  const d = decision({ orders: [abandoned()] }, 'abandoned_checkout');
  assert.equal(d.status, 'send');
  assert.match(d.mail.text, /hervatten/);
  assert.doesNotMatch(d.mail.text, /korting|%|€/i, 'no discount, no price');
  assert.match(decision({ orders: [abandoned({ created_at: '2026-11-12T08:00:00Z' })] }, 'abandoned_checkout').reason, /^due_/);
  assert.equal(decision({ orders: [abandoned({ created_at: '2026-11-08T06:00:00Z' })] }, 'abandoned_checkout').reason, 'window_passed');
  assert.equal(decision({ orders: [abandoned({ status: 'cancelled' })] }, 'abandoned_checkout').status, 'send', 'an expired or cancelled payment is still an unfinished checkout');
  assert.equal(decision({ orders: [order()] }, 'abandoned_checkout'), undefined, 'a paid order is never a candidate');
  assert.equal(decision({ orders: [abandoned({ consent_marketing: false })] }, 'abandoned_checkout'), undefined, 'no consent, no candidate (Telecommunicatiewet 11.7: no purchase, no customer exception)');
  assert.equal(decision({ orders: [abandoned()] }, 'abandoned_checkout', { resumeUrl: () => null }).reason, 'no_resume_link');
  const paidAfter = order({ id: id(2), status: 'paid', created_at: '2026-11-12T06:30:00Z', consent_marketing: false });
  assert.equal(decision({ orders: [abandoned(), paidAfter] }, 'abandoned_checkout').reason, 'bought_again');
  assert.equal(decision({ orders: [abandoned({ items: [] })] }, 'abandoned_checkout').reason, 'no_lines');
  assert.equal(decision({ orders: [abandoned()], suppressions: [{ email: 'anna@example.com', reason: 'unsubscribed', created_at: '2026-01-01' }] }, 'abandoned_checkout').reason, 'unsubscribed');
});
await check('abandoned_checkout: comes first in the day, and only once per order', () => {
  const ds = plan({ orders: [abandoned(), order({ id: id(3), email: 'bram@example.com' })] });
  assert.equal(ds.filter((d) => d.status === 'send')[0].flow, 'abandoned_checkout');
  const sends = [{ flow: 'abandoned_checkout', ref: `o-${id(1)}`, email: 'anna@example.com', sent_at: '2026-11-12T08:30:00Z' }];
  assert.equal(decision({ orders: [abandoned()], sends }, 'abandoned_checkout').reason, 'already_sent');
});

/* ── help with the key, day 3 ─────────────────────────────────────────── */

const plainKey = (over = {}) => order({ items: [{ ...KEY, service: 'product_only' }], delivered_at: '2026-11-08T10:00:00Z', ...over });
await check('program_help: 3 days after a key or housing arrived without a service; 7-day window; right guide per kind', () => {
  const d = decision({ orders: [plainKey()] }, 'program_help');
  assert.equal(d.status, 'send');
  assert.match(d.mail.text, /autosleutel-inleren-programmeren/);
  assert.match(d.mail.subject, /ingeleerd/);
  const h = decision({ orders: [plainKey({ items: [{ ...HOUSING, service: 'product_only' }] })] }, 'program_help');
  assert.match(h.mail.text, /sleutelbehuizing-vervangen/);
  assert.match(decision({ orders: [plainKey({ delivered_at: '2026-11-11T10:00:00Z' })] }, 'program_help').reason, /^due_/);
  assert.equal(decision({ orders: [plainKey({ delivered_at: '2026-10-25T10:00:00Z' })] }, 'program_help').reason, 'window_passed');
  assert.equal(decision({ orders: [plainKey({ items: [{ ...KEY, service: 'cut_only' }] })] }, 'program_help'), undefined, 'we did the work: no how-to');
  assert.equal(decision({ orders: [plainKey({ items: [KEY] })] }, 'program_help'), undefined, 'a legacy line without a service field gets nothing');
  assert.equal(decision({ orders: [plainKey({ items: [{ slug: 'unknown', title: 'x' }] })] }, 'program_help'), undefined, 'not a key or housing: no candidate');
  assert.equal(decision({ orders: [plainKey({ consent_marketing: false })] }, 'program_help').reason, 'no_consent');
  assert.equal(decision({ orders: [plainKey()], suppressions: [{ email: 'anna@example.com', reason: 'complained', created_at: '2026-01-01' }] }, 'program_help').reason, 'complained');
});
await check('program_help: neither waits for the 14-day gap nor blocks the review request after it', () => {
  const sends = [{ flow: 'abandoned_checkout', ref: `o-${id(9)}`, email: 'anna@example.com', sent_at: '2026-11-10T08:00:00Z' }];
  assert.equal(decision({ orders: [plainKey()], sends }, 'program_help').status, 'send', 'help is not held back by a recent mail');
  const both = plan({ orders: [plainKey({ delivered_at: '2026-11-05T10:00:00Z' })] });
  assert.deepEqual(both.filter((d) => d.status === 'send').map((d) => d.flow), ['program_help', 'review_request'], 'day-3 help and day-6 review both go out');
});

await check('lead_followup: due 2 days after the request, 5-day window', () => {
  assert.equal(decision({ leads: [lead()] }, 'lead_followup').status, 'send');
  assert.match(decision({ leads: [lead({ created_at: '2026-11-11T08:00:00Z' })] }, 'lead_followup').reason, /^due_/);
  assert.equal(decision({ leads: [lead({ created_at: '2026-11-01T08:00:00Z' })] }, 'lead_followup').reason, 'window_passed');
  assert.equal(decision({ leads: [lead({ email: null })] }, 'lead_followup'), undefined, 'no address, no candidate');
});
for (const [reason, l, s] of [
  ['no_consent', { consent_marketing: false }, {}],
  ['no_consent', { consent_marketing: null }, {}],
  ['bought_again', { status: 'sold' }, {}],
  ['lead_rejected', { status: 'rejected' }, {}],
  ['lead_duplicate', { status: 'duplicate' }, {}],
  ['lead_retracted', { retracted_at: '2026-11-10T00:00:00Z' }, {}],
  ['unsubscribed', {}, { suppressions: [{ email: 'pieter@example.com', reason: 'unsubscribed', created_at: '2026-01-01' }] }],
  ['complained', {}, { suppressions: [{ email: 'pieter@example.com', reason: 'complained', created_at: '2026-01-01' }] }],
]) {
  await check(`lead_followup stops: ${reason}${l.status ? ` (${l.status})` : ''}`, () => assert.equal(decision({ leads: [lead(l)], ...s }, 'lead_followup').reason, reason));
}
await check('lead_followup stops: bought in the shop after asking', () => {
  const o = order({ email: 'Pieter@example.com', status: 'paid', created_at: '2026-11-10T10:00:00Z', consent_marketing: false, shipped_at: null, delivered_at: null });
  assert.equal(decision({ leads: [lead()], orders: [o] }, 'lead_followup').reason, 'bought_again');
});

await check('frequency: one marketing mail per address per 14 days, across flows and within one run', () => {
  const sends = [{ flow: 'spare_key', ref: `o-${id(9)}`, email: 'anna@example.com', sent_at: '2026-11-01T09:00:00Z' }];
  assert.equal(decision({ orders: [order()], sends }, 'review_request').reason, 'mailed_recently');
  const both = plan({ orders: [order()], leads: [lead({ email: 'anna@example.com' })] });
  assert.equal(both.filter((d) => d.status === 'send').length, 1);
  assert.equal(both.find((d) => d.flow === 'lead_followup').reason, 'mailed_recently');
});
await check('daily cap: never more than 25 a day, counting what was already sent today', () => {
  const many = Array.from({ length: 40 }, (_, i) => order({ id: id(1000 + i), email: `c${i}@example.com` }));
  assert.equal(sentTo(plan({ orders: many })).length, 25);
  const today = Array.from({ length: 20 }, (_, i) => ({ flow: 'review_request', ref: `o-${id(5000 + i)}`, email: `x${i}@example.com`, sent_at: '2026-11-12T08:00:00Z' }));
  assert.equal(sentTo(plan({ orders: many, sends: today })).length, 5);
  assert.equal(plan({ orders: many }).filter((d) => d.reason === 'daily_cap').length, 15);
});
await check('no unsubscribe secret: nothing is sent at all', () => {
  assert.deepEqual(sentTo(plan({ orders: [order(), keyOrder({ id: id(2), email: 'b@example.com' })], leads: [lead()] }, { linkSecret: '' })), []);
  assert.equal(decision({ orders: [order()] }, 'review_request', { linkSecret: '' }).reason, 'no_unsubscribe_link');
});
await check('a bad address is skipped, not sent', () => {
  assert.equal(decision({ orders: [order({ email: 'not-an-address' })] }, 'review_request').reason, 'no_valid_email');
});

await check('mails: every one names the sender, says why it came, has the one-click link, and promises no price, discount or time', () => {
  const ds = plan({ orders: [order(), keyOrder({ id: id(2), email: 'b@example.com' }), housingOrder({ id: id(3), email: 'c@example.com' })], leads: [lead()] }).filter((d) => d.status === 'send');
  assert.deepEqual(ds.map((d) => d.flow).sort(), ['battery', 'lead_followup', 'review_request', 'spare_key']);
  for (const d of ds) {
    assert.ok(d.mail.text.includes(d.mail.unsubscribeUrl), d.flow);
    assert.match(d.mail.text, /Afmelden met één klik/);
    assert.match(d.mail.text, /U ontvangt deze e-mail omdat u/);
    assert.match(d.mail.text, /KvK \d+/);
    assert.doesNotMatch(d.mail.text, /€|euro|korting|gratis|garantie|binnen \d+ (dag|uur|werkdag)/i, d.flow);
    assert.doesNotMatch(d.mail.subject, /€|korting|gratis/i);
  }
  const review = ds.find((d) => d.flow === 'review_request').mail.text;
  assert.match(review, /tevreden, of juist niet/, 'asks everyone, not only the happy ones (ACM / Google)');
  assert.doesNotMatch(review, /5 sterren|vijf sterren/i);
});

await check('utm: buttons to our own site carry utm_campaign=<flow>; mailto and carriers are left alone', async () => {
  const { withUtm } = await import('../src/lib/mailHtml.ts');
  assert.match(withUtm('https://shop.test/bestelling/x/t', 'abandoned_checkout', 'https://shop.test'), /utm_source=email&utm_medium=flow&utm_campaign=abandoned_checkout/);
  assert.equal(withUtm('mailto:info@shop.test', 'spare_key', 'https://shop.test'), 'mailto:info@shop.test');
  assert.equal(withUtm('https://jouw.postnl.nl/track/1', 'order_shipped', 'https://shop.test'), 'https://jouw.postnl.nl/track/1');
  assert.equal(withUtm('https://shop.test/a?utm_campaign=x', 'y', 'https://shop.test'), 'https://shop.test/a?utm_campaign=x', 'never double-tag');
  const src_ = src('src/lib/marketing/flows.ts');
  for (const f of flows.FLOW_IDS) assert.match(src_, new RegExp(`campaign: '${f}'`), `${f} names its campaign`);
});

/* ── 5. nothing sends when the switch is off ──────────────────────────── */

await check('switch: off unless MARKETING_MAIL_ENABLED is exactly "true" and the flow is named', () => {
  assert.deepEqual(flows.enabledFlows({}), []);
  for (const v of ['1', 'yes', 'TRUE', 'True', ' true', 'on']) assert.deepEqual(flows.enabledFlows({ MARKETING_MAIL_ENABLED: v, MARKETING_FLOWS: 'review_request' }), [], v);
  assert.deepEqual(flows.enabledFlows({ MARKETING_MAIL_ENABLED: 'true' }), []);
  assert.deepEqual(flows.enabledFlows({ MARKETING_MAIL_ENABLED: 'true', MARKETING_FLOWS: 'review_request, nonsense,spare_key' }), ['review_request', 'spare_key']);
});
function deps(env, over = {}) {
  const calls = { send: 0, claim: 0, failed: 0, headers: [] };
  return {
    calls,
    deps: {
      env,
      loadSnapshot: async () => snap({ orders: [order(), keyOrder({ id: id(2), email: 'b@example.com' })], leads: [lead()] }),
      planOptions: opts(),
      send: async (_m, h) => { calls.send += 1; calls.headers.push(h); return true; },
      claim: async () => { calls.claim += 1; return true; },
      markFailed: async () => { calls.failed += 1; },
      ...over,
    },
  };
}
await check('switch off: the runner plans but never claims or sends', async () => {
  for (const env of [{}, { MARKETING_MAIL_ENABLED: 'false', MARKETING_FLOWS: 'review_request,spare_key,lead_followup' }, { MARKETING_MAIL_ENABLED: 'true' }]) {
    const { deps: d, calls } = deps(env);
    const r = await runner.runMarketing(d);
    assert.equal(calls.send + calls.claim, 0, JSON.stringify(env));
    assert.equal(r.sent, 0);
    assert.ok(r.decisions.some((x) => x.status === 'send'), 'the plan is still there to read');
  }
});
await check('dry run: never sends, even with everything switched on', async () => {
  const { deps: d, calls } = deps({ MARKETING_MAIL_ENABLED: 'true', MARKETING_FLOWS: 'review_request,spare_key,lead_followup,battery' });
  await runner.runMarketing(d, { dryRun: true });
  assert.equal(calls.send + calls.claim, 0);
});
await check('switch on: only the named flows send, each with one-click unsubscribe headers', async () => {
  const { deps: d, calls } = deps({ MARKETING_MAIL_ENABLED: 'true', MARKETING_FLOWS: 'review_request' });
  const r = await runner.runMarketing(d);
  assert.equal(r.sent, 1);
  assert.equal(calls.send, 1);
  assert.match(calls.headers[0]['List-Unsubscribe'], /^<https:\/\/shop\.test\/api\/afmelden\/o-[^>]+>$/);
  assert.equal(calls.headers[0]['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
});
await check('switch on: no claim in the send log = no mail; a failed send is marked and not retried', async () => {
  const a = deps({ MARKETING_MAIL_ENABLED: 'true', MARKETING_FLOWS: 'review_request,spare_key,lead_followup' }, { claim: async () => false });
  await runner.runMarketing(a.deps);
  assert.equal(a.calls.send, 0);
  const b = deps({ MARKETING_MAIL_ENABLED: 'true', MARKETING_FLOWS: 'review_request' }, { send: async () => false });
  const r = await runner.runMarketing(b.deps);
  assert.equal(r.failed, 1);
  assert.equal(b.calls.failed, 1);
});
await check('switch on: a snapshot that cannot be read (tables missing) throws, so nothing is sent', async () => {
  const { deps: d, calls } = deps({ MARKETING_MAIL_ENABLED: 'true', MARKETING_FLOWS: 'review_request' }, { loadSnapshot: async () => { throw new Error('marketing tables unavailable'); } });
  await assert.rejects(runner.runMarketing(d));
  assert.equal(calls.send, 0);
});
await check('loadSnapshot: refuses to plan without the suppression list', async () => {
  globalThis.__marketingDb = { from: () => ({ select: () => ({ gte: () => Promise.resolve({ data: null, error: { code: '42P01' } }), then: (r) => Promise.resolve({ data: null, error: { code: '42P01' } }).then(r) }) }) };
  await assert.rejects(store.loadSnapshot(NOW), /marketing tables unavailable/);
});
await check('cron: the runner is scheduled at most once a day, and the switch stays in the environment', () => {
  const vercel = JSON.parse(src('vercel.json'));
  const cron = (vercel.crons ?? []).find((c) => c.path === '/api/marketing/run');
  assert.ok(cron, 'daily cron present');
  assert.match(cron.schedule, /^\d+ \d+ \* \* \*$/, 'once a day (Hobby plans refuse anything more frequent)');
  assert.deepEqual(flows.enabledFlows({}), [], 'a cron run with nothing set plans and sends nothing');
});

/* ── 6. Resend webhook: bounces and complaints ────────────────────────── */

const WH = `whsec_${Buffer.from('webhook-secret-for-the-check').toString('base64')}`;
const body = JSON.stringify({ type: 'email.complained', data: { to: ['Anna@example.com'] } });
const ts = String(Math.floor(NOW.getTime() / 1000));
const sig = `v1,${svix.svixSign(WH, 'msg_1', ts, body)}`;
await check('webhook: a genuine Resend signature verifies (also among several)', () => {
  assert.ok(svix.svixVerify(WH, { id: 'msg_1', timestamp: ts, signature: sig }, body, Number(ts)));
  assert.ok(svix.svixVerify(WH, { id: 'msg_1', timestamp: ts, signature: `v1,bm9wZQ== ${sig}` }, body, Number(ts)));
});
await check('webhook: forged body, other id, old timestamp, wrong secret or missing header are refused', () => {
  const h = { id: 'msg_1', timestamp: ts, signature: sig };
  assert.equal(svix.svixVerify(WH, h, body.replace('Anna', 'Bram'), Number(ts)), false);
  assert.equal(svix.svixVerify(WH, { ...h, id: 'msg_2' }, body, Number(ts)), false);
  assert.equal(svix.svixVerify(WH, h, body, Number(ts) + 3600), false);
  assert.equal(svix.svixVerify(`whsec_${Buffer.from('other').toString('base64')}`, h, body, Number(ts)), false);
  assert.equal(svix.svixVerify('', h, body, Number(ts)), false);
  assert.equal(svix.svixVerify(WH, { ...h, signature: null }, body, Number(ts)), false);
  assert.equal(svix.svixVerify(WH, { ...h, signature: sig.replace('v1,', 'v2,') }, body, Number(ts)), false);
});
await check('webhook: complaint and permanent bounce suppress; a temporary bounce or a delivery does not', () => {
  assert.deepEqual(svix.suppressionFromEvent(JSON.parse(body)), { email: 'Anna@example.com', reason: 'complained' });
  assert.deepEqual(svix.suppressionFromEvent({ type: 'email.bounced', data: { to: ['a@example.com'], bounce: { type: 'Permanent' } } }), { email: 'a@example.com', reason: 'bounced' });
  assert.deepEqual(svix.suppressionFromEvent({ type: 'email.bounced', data: { to: ['a@example.com'] } }), { email: 'a@example.com', reason: 'bounced' });
  assert.equal(svix.suppressionFromEvent({ type: 'email.bounced', data: { to: ['a@example.com'], bounce: { type: 'Transient' } } }), null);
  assert.equal(svix.suppressionFromEvent({ type: 'email.delivered', data: { to: ['a@example.com'] } }), null);
  assert.equal(svix.suppressionFromEvent({ type: 'email.complained', data: {} }), null);
});

await check('events: delivered/opened/clicked/bounced/complained are normalised with message id and time; unknown types are ignored', () => {
  const clicked = { type: 'email.clicked', created_at: '2026-11-12T08:00:00.000Z', data: { email_id: 'msg_1', to: ['Anna@example.com'], click: { link: 'https://shop.test/bestelling/x?utm_campaign=review_request', timestamp: '2026-11-12T08:05:00.000Z' } } };
  assert.deepEqual(svix.marketingEventFromPayload(clicked), { type: 'clicked', email: 'Anna@example.com', providerId: 'msg_1', url: 'https://shop.test/bestelling/x?utm_campaign=review_request', occurredAt: '2026-11-12T08:05:00.000Z' });
  assert.equal(svix.marketingEventFromPayload({ type: 'email.opened', created_at: '2026-11-12T08:00:00.000Z', data: { email_id: 'msg_1', to: ['a@example.com'] } }).type, 'opened');
  assert.equal(svix.marketingEventFromPayload({ type: 'email.delivered', data: { email_id: 'msg_1', to: 'a@example.com' } }).providerId, 'msg_1');
  assert.equal(svix.marketingEventFromPayload({ type: 'email.sent', data: {} }), null, 'sent is ours, not Resend\'s');
  assert.equal(svix.marketingEventFromPayload({ type: 'contact.created', data: {} }), null);
});
await check('runner: the provider message id is stored on the send row, a boolean send is not', async () => {
  const stored = [];
  const deps = (sendResult) => ({
    env: { MARKETING_MAIL_ENABLED: 'true', MARKETING_FLOWS: 'review_request' },
    loadSnapshot: async () => snap({ orders: [order()] }),
    planOptions: opts(),
    send: async () => sendResult,
    claim: async () => true,
    markFailed: async () => {},
    markSent: async (flow, ref, id) => { stored.push([flow, ref, id]); },
  });
  const r1 = await runner.runMarketing(deps('msg_42'));
  assert.equal(r1.sent, 1);
  assert.deepEqual(stored, [['review_request', `o-${id(1)}`, 'msg_42']]);
  const r2 = await runner.runMarketing(deps(true));
  assert.equal(r2.sent, 1);
  assert.equal(stored.length, 1, 'a bare true carries no id to store');
});
await check('migration 0084: additive and safe to run twice', () => {
  const sql = src('supabase/0084_marketing_events.sql');
  for (const line of sql.split('\n').filter((l) => /^\s*(alter table .* add column|create (table|index))/i.test(l))) assert.match(line, /if not exists/i, line);
  assert.doesNotMatch(sql, /\b(drop table|delete from|truncate|drop column)\b/i);
  assert.match(sql, /svix_id\s+text unique/);
});

/* ── 7. the fixture the dry run uses ──────────────────────────────────── */

await check('fixture: the dry run selects exactly the intended people, plus day-3 help for the five whose key arrived this week', () => {
  const raw = JSON.parse(src('scripts/fixtures/marketing-snapshot.json'));
  const catalog = (s) => ({ 'afstandsbediening-voor-volkswagen-3-knoppen-18r1vv': 'afstandsbedieningen', 'sleutelbehuizing-voor-peugeot-en-opel-3620': 'behuizingen', 'varta-v397-knoopcelbatterij-269706v3': 'batterijen' })[s] ?? null;
  const ds = flows.planMarketing({ ...raw, now: new Date(raw.now) }, opts({ categoryOf: catalog }));
  assert.deepEqual(sentTo(ds).sort(), ['anna@example.com', 'anna@example.com', 'bram@example.com', 'bram@example.com', 'dirk@example.com', 'eva@example.com', 'karin@example.com', 'lars@example.com', 'mila@example.com', 'pieter@example.com']);
  assert.deepEqual(ds.filter((d) => d.status === 'send' && d.flow === 'program_help').map((d) => d.email).sort(), ['anna@example.com', 'bram@example.com', 'dirk@example.com', 'lars@example.com', 'mila@example.com']);
  for (const o of raw.orders) if (/SEND/.test(o._note)) assert.ok(sentTo(ds).includes(o.email), o._note);
});

/* ── report ───────────────────────────────────────────────────────────── */

if (failures.length) {
  console.error(`FAILED ${failures.length} of ${passed + failures.length} checks:`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`OK: ${passed} checks passed`);
