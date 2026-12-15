/* npx tsx scripts/check-google-reviews.mts: the Google review dialog opens only for the buyer's own tab, after marketing consent, once. */
import assert from 'node:assert/strict';

const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const scripts: { src?: string }[] = [];
const win = { location: { hostname: 'www.autosleutel24.nl' }, localStorage: store() } as Record<string, unknown>;
Object.assign(globalThis, { window: win, localStorage: win.localStorage, sessionStorage: store(), document: { cookie: '', createElement: () => ({}), head: { appendChild: (s: object) => scripts.push(s) } } });

const { CONSENT_KEY, CONSENT_VERSION } = await import('../src/lib/consent');
const { dayFromNow, offerGoogleReview, rememberBuyer } = await import('../src/lib/googleReviews');
const consent = (marketing: boolean) => (win.localStorage as Storage).setItem(CONSENT_KEY, JSON.stringify({ version: CONSENT_VERSION, at: new Date().toISOString(), necessary: true, statistics: false, marketing }));

assert.equal(dayFromNow(7, Date.UTC(2026, 11, 28)), '2027-01-04');
consent(true); offerGoogleReview('AS24-26-AAAAAA', 7);
assert.equal(scripts.length, 0, 'someone who only has the order number gets no dialog');
consent(false); rememberBuyer('a@b.nl', 'BE'); offerGoogleReview('AS24-26-AAAAAA', 7);
assert.equal(scripts.length, 0, 'no marketing consent, nothing goes to Google');
consent(true); rememberBuyer('a@b.nl', 'BE'); offerGoogleReview('AS24-26-AAAAAA', 7);
assert.equal(scripts.length, 1);
let sent: Record<string, unknown> = {};
win.gapi = { load: (_: string, f: () => void) => f(), surveyoptin: { render: (o: Record<string, unknown>) => { sent = o; } } };
(win.renderOptIn as () => void)();
assert.deepEqual(Object.keys(sent).sort(), ['delivery_country', 'email', 'estimated_delivery_date', 'merchant_id', 'order_id']);
assert.equal(sent.delivery_country, 'BE');
offerGoogleReview('AS24-26-AAAAAA', 7);
assert.equal(scripts.length, 1, 'once per order');
console.log('ok');
