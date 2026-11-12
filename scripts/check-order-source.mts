/* eslint-disable @typescript-eslint/ban-ts-comment, @typescript-eslint/no-explicit-any */
// @ts-nocheck — a Node script (uses node:module hooks and .ts imports that the app's tsconfig does not model); run, not compiled.
// node scripts/check-order-source.mts      (Node 24+; older: node --experimental-strip-types ...)
//
// Self-check for "where did this order come from" (src/lib/orderSource.ts, src/lib/firstTouch.ts,
// supabase/0080_order_source.sql): what is kept and cleaned, the labels, the click-id cookie, the
// consent gate in the browser, and above all that a missing column or a failing database can never
// stop an order. A fake database and a fake browser; no network, no files written.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    const withExt = (s: string) => (/\.(ts|tsx|mts|js|mjs|jsx|json)$/.test(s) ? s : `${s}.ts`);
    if (specifier.startsWith('@/')) return nextResolve(new URL(`../src/${withExt(specifier.slice(2))}`, import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});

const src = await import('../src/lib/orderSource.ts');
const consent = await import('../src/lib/consent.ts');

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

const OWN = ['www.autosleutel24.nl', 'autosleutel24.nl'];
const landing = (over: Record<string, unknown> = {}) =>
  src.buildFirstTouch({ search: '', referrer: '', pathname: '/webshop/product/x', ownHosts: OWN, ...over });

/* ── cleaning what comes in ───────────────────────────────────────────── */

await check('only known keys survive, and only as strings', () => {
  const t = src.sanitizeTouch({ gclid: 'abc', name: 'Jan', email: 'j@x.nl', utm_source: 5, fbclid: ['x'], __proto__: { x: 1 } });
  assert.deepEqual(t, { gclid: 'abc' });
});

await check('junk input is an empty touch, never a throw', () => {
  for (const v of [null, undefined, 'x', 5, [], [1], () => 1]) assert.deepEqual(src.sanitizeTouch(v), {});
});

await check('values are trimmed, stripped of control characters and capped', () => {
  const t = src.sanitizeTouch({ utm_source: '  news\u0000letter\n ', utm_campaign: 'c'.repeat(999), gclid: 'g'.repeat(900) });
  assert.equal(t.utm_source, 'newsletter');
  assert.equal(t.utm_campaign.length, 150);
  assert.equal(t.gclid.length, 500);
});

await check('the referrer keeps host and path, never the query (a search term can be personal)', () => {
  const t = src.sanitizeTouch({ referrer: 'https://www.google.com/search?q=sleutel+AB123C&x=1#top' });
  assert.equal(t.referrer, 'google.com/search');
});

await check('a referrer that is not a web address is dropped', () => {
  assert.equal(src.sanitizeTouch({ referrer: 'javascript:alert(1)' }).referrer, undefined);
  assert.equal(src.sanitizeTouch({ referrer: '' }).referrer, undefined);
});

await check('the landing page is a path on our site without query or fragment', () => {
  assert.equal(src.sanitizeTouch({ landing_page: '/webshop/zoeken?q=AB-123-C#x' }).landing_page, '/webshop/zoeken');
  assert.equal(src.sanitizeTouch({ landing_page: '//evil.example/x' }).landing_page, undefined);
  assert.equal(src.sanitizeTouch({ landing_page: 'https://evil.example/' }).landing_page, undefined);
});

await check('sanitising twice gives the same result (a stored touch survives being read back)', () => {
  const once = landing({ search: '?gclid=G1&utm_source=nl&utm_medium=email&gad_campaignid=123&kw=sleutel', referrer: 'https://www.autosleutel24.nl/autosleutel-bijmaken?x=1' });
  assert.deepEqual(src.sanitizeTouch(once), once);
});

/* ── reading a landing ────────────────────────────────────────────────── */

await check('a paid landing yields the click id, the utm values and Google campaign id and keyword', () => {
  const t = landing({ search: '?gclid=G1&utm_source=google&utm_medium=cpc&utm_campaign=shopping-nl&gad_campaignid=2233&kw=autosleutel+golf' });
  assert.equal(t.gclid, 'G1');
  assert.equal(t.utm_source, 'google');
  assert.equal(t.utm_medium, 'cpc');
  assert.equal(t.utm_campaign, 'shopping-nl');
  assert.equal(t.campaign_id, '2233');
  assert.equal(t.keyword, 'autosleutel golf');
  assert.equal(t.landing_page, '/webshop/product/x');
});

await check('unrelated query parameters (search terms, plates) are never kept', () => {
  const t = landing({ search: '?q=AB123C&kenteken=AB123C&page=2' });
  assert.deepEqual(t, { landing_page: '/webshop/product/x' });
});

await check('a referrer from our own main site is kept but flagged, so it is not mistaken for an outside source', () => {
  const t = landing({ referrer: 'https://www.autosleutel24.nl/autosleutel-bijmaken' });
  assert.equal(t.referrer, '(eigen site) autosleutel24.nl/autosleutel-bijmaken');
  assert.equal(src.classifySource(t), 'website');
});

/* ── the label ────────────────────────────────────────────────────────── */

const label = (t: Record<string, string>) => src.classifySource(src.sanitizeTouch(t));
await check('labels: ad click id, shopping, meta, campaign, organic, referral, direct, nothing', () => {
  assert.equal(label({ gclid: 'G' }), 'ads');
  assert.equal(label({ msclkid: 'M' }), 'ads');
  assert.equal(label({ oppref: 'O' }), 'ads');
  assert.equal(label({ gclid: 'G', utm_campaign: 'Shopping NL' }), 'shopping');
  assert.equal(label({ utm_medium: 'cpc', utm_source: 'google' }), 'ads');
  assert.equal(label({ fbclid: 'F' }), 'meta');
  assert.equal(label({ utm_source: 'instagram' }), 'meta');
  assert.equal(label({ utm_source: 'nieuwsbrief', utm_medium: 'email' }), 'campaign');
  assert.equal(label({ referrer: 'https://www.google.nl/' }), 'organic');
  assert.equal(label({ referrer: 'https://www.bing.com/search?q=x' }), 'organic');
  assert.equal(label({ referrer: 'https://chatgpt.com/' }), 'referral');
  assert.equal(label({ referrer: 'https://forum.example.nl/topic/1' }), 'referral');
  assert.equal(label({ landing_page: '/webshop' }), 'direct');
  assert.equal(label({}), null);
});

await check('a paid click beats an organic referrer; a campaign beats a plain referrer', () => {
  assert.equal(label({ gclid: 'G', referrer: 'https://www.google.nl/' }), 'ads');
  assert.equal(label({ utm_source: 'mail', referrer: 'https://www.google.nl/' }), 'campaign');
});

await check('"nothing recorded" is null, not "direct": a visitor who did not agree is unknown, not direct', () => {
  assert.equal(src.orderSourceColumns({}), null);
  assert.equal(src.orderSourceColumns({ landing_page: '/webshop' }).source, 'direct');
});

await check('describeSource gives the office one readable line, and null when nothing is known', () => {
  assert.equal(src.describeSource(null), null);
  assert.equal(src.describeSource({ source: null }), null);
  assert.equal(src.describeSource({ source: 'ads', gclid: 'G', campaign_id: '2233', keyword: 'golf' }), 'advertentie (gclid, campagne 2233, zoekwoord golf)');
  assert.equal(src.describeSource({ source: 'organic', referrer: 'google.com/search' }), 'zoekmachine (organisch) (via google.com/search)');
});

/* ── the click-id cookie ──────────────────────────────────────────────── */

const cookieOf = (o: unknown) => `a=1; as24_clickid=${encodeURIComponent(JSON.stringify(o))}; b=2`;
await check('click ids are read from the main site cookie, and only the five known ones', () => {
  const t = src.clickIdsFromCookie(cookieOf({ gclid: 'G1', msclkid: 'M1', oppref: 'O1', email: 'x@y.nl', utm_source: 'evil' }));
  assert.deepEqual(t, { gclid: 'G1', msclkid: 'M1', oppref: 'O1' });
});

await check('a missing, broken or hostile cookie is no click ids, never a throw', () => {
  for (const h of [null, undefined, '', 'a=1', 'as24_clickid=%E0%A4%A', 'as24_clickid=notjson', `as24_clickid=${encodeURIComponent('[1,2]')}`, `as24_clickid=${encodeURIComponent('null')}`]) {
    assert.deepEqual(src.clickIdsFromCookie(h), {});
  }
});

await check('the browser\'s first touch wins over the cookie; the cookie fills what is missing', () => {
  const m = src.mergeClickIds({ gclid: 'FIRST', utm_source: 'x' }, { gclid: 'COOKIE', msclkid: 'M' });
  assert.deepEqual(m, { gclid: 'FIRST', utm_source: 'x', msclkid: 'M' });
});

/* ── which touch is kept ──────────────────────────────────────────────── */

await check('the first touch stands; a later plain page view does not replace it', () => {
  assert.equal(src.shouldReplaceTouch(null, { landing_page: '/a' }), true);
  assert.equal(src.shouldReplaceTouch({}, { landing_page: '/a' }), true);
  assert.equal(src.shouldReplaceTouch({ landing_page: '/a', referrer: 'google.com' }, { landing_page: '/b' }), false);
});

await check('an earlier direct visit does not hide a later ad click, but one ad click does not replace another', () => {
  assert.equal(src.shouldReplaceTouch({ landing_page: '/a' }, { gclid: 'G', landing_page: '/b' }), true);
  assert.equal(src.shouldReplaceTouch({ gclid: 'FIRST' }, { gclid: 'SECOND' }), false);
});

/* ── the columns ──────────────────────────────────────────────────────── */

await check('every column the code can write exists in the SQL file the owner runs', () => {
  const sql = readFileSync(new URL('../supabase/0080_order_source.sql', import.meta.url), 'utf8');
  const inSql = [...sql.matchAll(/add column if not exists (\w+)/g)].map((m) => m[1]).sort();
  assert.deepEqual([...src.ORDER_SOURCE_COLUMNS].sort(), inSql);
});

await check('the SQL file is additive and safe to run twice: no drop, no delete, no update, no non-idempotent create', () => {
  const sql = readFileSync(new URL('../supabase/0080_order_source.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '');
  assert.ok(!/\b(drop|delete|truncate|update)\b/i.test(sql), 'destructive statement');
  assert.ok(!/alter\s+column|rename|set\s+not\s+null/i.test(sql));
  for (const m of sql.matchAll(/add column\s+(?!if not exists)/gi)) assert.fail(`add column without "if not exists": ${m[0]}`);
  assert.ok(!/create\s+index\s+(?!if not exists)/i.test(sql), 'create index without "if not exists"');
});

await check('only source columns are ever written: no name, e-mail, address or plate', () => {
  const c = src.orderSourceColumns(src.sanitizeTouch({ gclid: 'G', name: 'Jan', email: 'a@b.nl', postcode: '1234AB', kenteken: 'AB123C', utm_source: 'x' }));
  for (const k of Object.keys(c)) assert.ok(src.ORDER_SOURCE_COLUMNS.includes(k), k);
  assert.ok(!('name' in c) && !('email' in c) && !('postcode' in c) && !('kenteken' in c));
});

/* ── writing it: never in the way of an order ─────────────────────────── */

function fakeDb(result: { error: unknown } | 'throw') {
  const calls: any[] = [];
  return {
    calls,
    from(table: string) {
      const call: any = { table, filters: {} };
      calls.push(call);
      const chain: any = {
        update(values: unknown) { call.update = values; return chain; },
        select(cols: string) { call.select = cols; return chain; },
        // Awaitable on its own (update().eq()) and chainable (select().eq().maybeSingle()), like supabase-js.
        eq(col: string, val: unknown) {
          call.filters[col] = val;
          const settle = () => (result === 'throw' ? Promise.reject(new Error('connection reset')) : Promise.resolve(result));
          return { then: (ok: any, bad: any) => settle().then(ok, bad), maybeSingle: settle };
        },
      };
      return chain;
    },
  };
}
const quiet = async <T,>(fn: () => Promise<T>) => {
  const warn = console.warn;
  console.warn = () => {};
  try { return await fn(); } finally { console.warn = warn; }
};

await check('a paid landing is written to that one order, nothing else', async () => {
  const db = fakeDb({ error: null });
  const out = await src.storeOrderSource(db, 'order-1', { utm_source: 'google', utm_medium: 'cpc', landing_page: '/webshop/p' }, cookieOf({ gclid: 'G9' }));
  assert.equal(out, 'stored');
  assert.equal(db.calls.length, 1);
  assert.equal(db.calls[0].table, 'orders');
  assert.deepEqual(db.calls[0].filters, { id: 'order-1' });
  assert.equal(db.calls[0].update.source, 'ads');
  assert.equal(db.calls[0].update.gclid, 'G9');
  assert.equal(db.calls[0].update.landing_page, '/webshop/p');
});

await check('a visitor with no consent and no click id costs no database call at all', async () => {
  const db = fakeDb({ error: null });
  assert.equal(await src.storeOrderSource(db, 'order-1', {}, 'a=1'), 'nothing');
  assert.equal(await src.storeOrderSource(db, 'order-1', undefined, null), 'nothing');
  assert.equal(db.calls.length, 0);
});

await check('BEFORE THE SQL IS RUN: a missing column is a warning, not an error for the order', async () => {
  const db = fakeDb({ error: { code: 'PGRST204', message: "Could not find the 'source' column of 'orders' in the schema cache" } });
  assert.equal(await quiet(() => src.storeOrderSource(db, 'order-1', { gclid: 'G' }, null)), 'failed');
});

await check('a database that throws never reaches the caller', async () => {
  const db = fakeDb('throw');
  assert.equal(await quiet(() => src.storeOrderSource(db, 'order-1', { gclid: 'G' }, null)), 'failed');
});

await check('reading the source for the notification: a line when stored, null before the columns exist or on any failure', async () => {
  assert.equal(await src.readOrderSource(fakeDb({ data: { source: 'ads', gclid: 'G', campaign_id: '5' }, error: null }), 'o'), 'advertentie (gclid, campagne 5)');
  assert.equal(await src.readOrderSource(fakeDb({ data: null, error: { code: '42703', message: 'column orders.source does not exist' } }), 'o'), null);
  assert.equal(await src.readOrderSource(fakeDb('throw'), 'o'), null);
  assert.equal(await src.readOrderSource(fakeDb({ data: { source: null }, error: null }), 'o'), null);
});

await check('the order insert and the paid-transition select do not mention the new columns (they would fail before the SQL is run)', () => {
  const route = readFileSync(new URL('../src/app/api/checkout/route.ts', import.meta.url), 'utf8');
  const insert = route.slice(route.indexOf('.insert(['), route.indexOf(".select('id, order_number')"));
  assert.ok(insert.length > 100, 'could not find the insert');
  for (const col of src.ORDER_SOURCE_COLUMNS) assert.ok(!new RegExp(`\\b${col}\\b`).test(insert), `insert mentions ${col}`);
  assert.ok(route.includes('storeOrderSource('), 'route must store the source');
  assert.ok(route.indexOf('storeOrderSource(') > route.indexOf('createdId = order.id'), 'source is stored only after the order exists');
  const fin = readFileSync(new URL('../src/lib/orderFinalize.ts', import.meta.url), 'utf8');
  const sel = fin.slice(fin.indexOf('.select('), fin.indexOf(');', fin.indexOf('.select(')));
  for (const col of src.ORDER_SOURCE_COLUMNS) assert.ok(!new RegExp(`\\b${col}\\b`).test(sel), `finalize select mentions ${col}`);
});

await check('the customer confirmation never carries the source; the office mail and Slack do', () => {
  const email = readFileSync(new URL('../src/lib/email.ts', import.meta.url), 'utf8');
  const confirmation = email.slice(email.indexOf('export function orderConfirmation'), email.indexOf('export function orderNotification'));
  assert.ok(!/source|Bron/.test(confirmation), 'source leaked into the customer mail');
  assert.ok(email.includes('Bron: ${order.source}'));
  assert.ok(readFileSync(new URL('../src/lib/slack.ts', import.meta.url), 'utf8').includes('Bron: ${order.source}'));
});

/* ── the browser half: the consent gate ───────────────────────────────── */

function fakeBrowser(consentChoice: { statistics: boolean; marketing: boolean } | null, url: string, referrer: string) {
  const store = (): any => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
  };
  const local = store();
  const session = store();
  if (consentChoice) local.setItem(consent.CONSENT_KEY, JSON.stringify({ version: consent.CONSENT_VERSION, at: new Date().toISOString(), ...consentChoice }));
  const u = new URL(url);
  globalThis.window = { localStorage: local, sessionStorage: session, location: { search: u.search, pathname: u.pathname, hostname: u.hostname } };
  globalThis.document = { cookie: '', referrer };
  return { session, local };
}
const ft = await import('../src/lib/firstTouch.ts');

await check('NO CONSENT: nothing is written to the browser and nothing is sent', () => {
  const b = fakeBrowser(null, 'https://www.autosleutel24.nl/webshop/product/x?utm_source=nl&gclid=G', 'https://www.google.com/');
  ft.captureFirstTouch();
  assert.equal(b.session.m.size, 0);
  assert.deepEqual(ft.readFirstTouch(), {});
});

await check('CONSENT DENIED (both categories off): nothing is written either', () => {
  const b = fakeBrowser({ statistics: false, marketing: false }, 'https://www.autosleutel24.nl/webshop/?utm_source=nl', '');
  ft.captureFirstTouch();
  assert.equal(b.session.m.size, 0);
});

await check('statistics consent: the landing is remembered, without the query string', () => {
  const b = fakeBrowser({ statistics: true, marketing: false }, 'https://www.autosleutel24.nl/webshop/product/x?utm_source=nl&utm_medium=email&q=AB123C', 'https://www.google.com/search?q=x');
  ft.captureFirstTouch();
  const t = ft.readFirstTouch();
  assert.equal(t.utm_source, 'nl');
  assert.equal(t.referrer, 'google.com/search');
  assert.equal(t.landing_page, '/webshop/product/x');
  assert.ok(!b.session.m.get('as24_first_touch').includes('AB123C'));
});

await check('marketing consent alone is enough too', () => {
  fakeBrowser({ statistics: false, marketing: true }, 'https://www.autosleutel24.nl/webshop/?gclid=G', '');
  ft.captureFirstTouch();
  assert.equal(ft.readFirstTouch().gclid, 'G');
});

await check('the first touch stands when the visitor browses on; an ad click replaces an earlier plain visit', () => {
  const b = fakeBrowser({ statistics: true, marketing: false }, 'https://www.autosleutel24.nl/webshop/a', 'https://forum.example.nl/');
  ft.captureFirstTouch();
  globalThis.window.location = { search: '', pathname: '/webshop/b', hostname: 'www.autosleutel24.nl' };
  globalThis.document.referrer = '';
  ft.captureFirstTouch();
  assert.equal(ft.readFirstTouch().landing_page, '/webshop/a');
  globalThis.window.location = { search: '?gclid=G2', pathname: '/webshop/c', hostname: 'www.autosleutel24.nl' };
  ft.captureFirstTouch();
  assert.equal(ft.readFirstTouch().gclid, 'G2');
  assert.ok(b.session.m.size === 1);
});

await check('consent withdrawn after capture: the stored touch is not sent at checkout', () => {
  const b = fakeBrowser({ statistics: true, marketing: false }, 'https://www.autosleutel24.nl/webshop/?utm_source=nl', '');
  ft.captureFirstTouch();
  assert.equal(ft.readFirstTouch().utm_source, 'nl');
  b.local.setItem(consent.CONSENT_KEY, JSON.stringify({ version: consent.CONSENT_VERSION, at: new Date().toISOString(), statistics: false, marketing: false }));
  assert.deepEqual(ft.readFirstTouch(), {});
});

await check('blocked storage never throws', () => {
  fakeBrowser({ statistics: true, marketing: false }, 'https://www.autosleutel24.nl/webshop/', '');
  globalThis.window.sessionStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  ft.captureFirstTouch();
  assert.deepEqual(ft.readFirstTouch(), {});
});

await check('a tampered sessionStorage value is cleaned on the way out', () => {
  const b = fakeBrowser({ statistics: true, marketing: false }, 'https://www.autosleutel24.nl/webshop/', '');
  b.session.setItem('as24_first_touch', JSON.stringify({ utm_source: 'ok', email: 'a@b.nl', landing_page: 'https://evil.example/', referrer: 'javascript:x' }));
  assert.deepEqual(ft.readFirstTouch(), { utm_source: 'ok' });
});

delete globalThis.window;
delete globalThis.document;

if (failures.length) {
  console.error(`FAILED ${failures.length} of ${passed + failures.length}:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`OK: ${passed} checks passed`);
