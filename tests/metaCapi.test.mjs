// Run: node --test tests/metaCapi.test.mjs   (Node 22.18+ reads the .ts file directly)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  buildPurchaseEvent, sendPurchase, marketingConsent, readCookie, phoneDigits, hashedEmail, hashedPhone,
  cleanFbp, cleanFbc, fbcFromClickId, META_GRAPH_VERSION,
} from '../src/lib/metaCapi.ts';

const sha = (v) => createHash('sha256').update(v).digest('hex');
const NOW = 1_798_200_000;
const sale = (over = {}) => ({
  orderNumber: 'AS24-26-ABC123',
  value: 49.95,
  paidAt: NOW - 60,
  items: [{ id: 'vw-golf-7-sleutel', quantity: 1, price: 44.95 }, { id: 'cr2032', quantity: 2, price: 2.5 }],
  sourceUrl: 'https://www.autosleutel24.nl/webshop/bedankt',
  email: ' Jan.Jansen@Example.NL ',
  phone: '06 12 34 56 78',
  country: 'NL',
  ip: '203.0.113.7',
  userAgent: 'Mozilla/5.0 test',
  fbp: 'fb.1.1798100000000.1234567890',
  fbc: 'fb.1.1798100000000.AbCdEf-123_x',
  ...over,
});

test('consent: only a stored "marketing accepted" counts', () => {
  assert.equal(marketingConsent('as24_consent=11'), true);
  assert.equal(marketingConsent('_ga=GA1.1.1; as24_consent=01; x=y'), true);
  assert.equal(marketingConsent('as24_consent=10'), false);
  assert.equal(marketingConsent('as24_consent=00'), false);
  assert.equal(marketingConsent('as24_consent=1'), false);
  assert.equal(marketingConsent('as24_consent=true'), false);
  assert.equal(marketingConsent('xas24_consent=11'), false);
  assert.equal(marketingConsent(''), false);
  assert.equal(marketingConsent(null), false);
});

test('readCookie: finds one cookie, decodes it, survives a broken value', () => {
  assert.equal(readCookie('a=1; _fbp=fb.1.2.3; b=2', '_fbp'), 'fb.1.2.3');
  assert.equal(readCookie('a=%7B%22x%22%3A1%7D', 'a'), '{"x":1}');
  assert.equal(readCookie('a=%E0%A4%A', 'a'), null);
  assert.equal(readCookie('a=1', 'b'), null);
});

test('phone numbers get a country code and lose everything that is not a digit', () => {
  assert.equal(phoneDigits('06 12 34 56 78', 'NL'), '31612345678');
  assert.equal(phoneDigits('06-12345678'), '31612345678');
  assert.equal(phoneDigits('+31 6 12345678', 'BE'), '31612345678');
  assert.equal(phoneDigits('0031612345678'), '31612345678');
  assert.equal(phoneDigits('0470 12 34 56', 'BE'), '32470123456');
  assert.equal(phoneDigits('12345'), null);
  assert.equal(phoneDigits(''), null);
  assert.equal(phoneDigits(null), null);
});

test('e-mail and phone are hashed the way Meta asks: normalised first', () => {
  assert.equal(hashedEmail(' Jan.Jansen@Example.NL '), sha('jan.jansen@example.nl'));
  assert.equal(hashedEmail('not-an-address'), null);
  assert.equal(hashedPhone('06 12 34 56 78', 'NL'), sha('31612345678'));
});

test('fbp / fbc: only values of Meta\'s own shape pass', () => {
  assert.equal(cleanFbp('fb.1.1798100000000.1234567890'), 'fb.1.1798100000000.1234567890');
  assert.equal(cleanFbp('<script>'), null);
  assert.equal(cleanFbc('fb.1.1798100000000.AbC-_1'), 'fb.1.1798100000000.AbC-_1');
  assert.equal(cleanFbc('fb.1.1798100000000.a b'), null);
  assert.equal(fbcFromClickId('IwAR0abc_DEF-9', 1798100000123.7), 'fb.1.1798100000123.IwAR0abc_DEF-9');
  assert.equal(fbcFromClickId('', 1798100000000), null);
  assert.equal(fbcFromClickId(null, 1798100000000), null);
});

test('the event: same id as the pixel, hashed contact details, no plain ones', () => {
  const e = buildPurchaseEvent(sale(), NOW);
  assert.equal(e.event_name, 'Purchase');
  assert.equal(e.event_id, 'AS24-26-ABC123');
  assert.equal(e.event_time, NOW - 60);
  assert.equal(e.action_source, 'website');
  assert.equal(e.event_source_url, 'https://www.autosleutel24.nl/webshop/bedankt');
  assert.deepEqual(e.user_data, {
    em: [sha('jan.jansen@example.nl')],
    ph: [sha('31612345678')],
    client_ip_address: '203.0.113.7',
    client_user_agent: 'Mozilla/5.0 test',
    fbp: 'fb.1.1798100000000.1234567890',
    fbc: 'fb.1.1798100000000.AbCdEf-123_x',
  });
  assert.deepEqual(e.custom_data, {
    currency: 'EUR',
    value: 49.95,
    order_id: 'AS24-26-ABC123',
    content_type: 'product',
    content_ids: ['vw-golf-7-sleutel', 'cr2032'],
    contents: [{ id: 'vw-golf-7-sleutel', quantity: 1, item_price: 44.95 }, { id: 'cr2032', quantity: 2, item_price: 2.5 }],
    num_items: 3,
  });
  const text = JSON.stringify(e);
  assert.ok(!/jansen/i.test(text), 'plain e-mail must not be in the event');
  assert.ok(!text.includes('0612345678') && !text.includes('31612345678'), 'plain phone must not be in the event');
});

test('the event: missing or unusable values are left out, and the time is never in the future', () => {
  const e = buildPurchaseEvent(sale({ email: null, phone: 'x', ip: 'unknown', userAgent: null, fbp: 'nope', fbc: null, paidAt: NOW + 500 }), NOW);
  assert.deepEqual(e.user_data, {});
  assert.equal(e.event_time, NOW);
});

const fakeFetch = (status, body = {}) => {
  const calls = [];
  const impl = async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify(body), { status }); };
  return { calls, impl };
};

test('send: without a pixel id or token nothing is requested', async () => {
  const f = fakeFetch(200);
  assert.equal(await sendPurchase(sale(), { pixelId: '', accessToken: 't' }, f.impl, NOW), 'not-configured');
  assert.equal(await sendPurchase(sale(), { pixelId: '1490596952559271', accessToken: '' }, f.impl, NOW), 'not-configured');
  assert.equal(await sendPurchase(sale(), { pixelId: 'abc', accessToken: 't' }, f.impl, NOW), 'not-configured');
  assert.equal(f.calls.length, 0);
});

test('send: an order paid more than 7 days ago is not sent', async () => {
  const f = fakeFetch(200);
  assert.equal(await sendPurchase(sale({ paidAt: NOW - 8 * 86400 }), { pixelId: '1490596952559271', accessToken: 't' }, f.impl, NOW), 'too-old');
  assert.equal(f.calls.length, 0);
});

test('send: one POST to the pixel, token in the body and not in the address', async () => {
  const f = fakeFetch(200, { events_received: 1 });
  const result = await sendPurchase(sale(), { pixelId: '1490596952559271', accessToken: 'SECRET-TOKEN', testEventCode: 'TEST123' }, f.impl, NOW);
  assert.equal(result, 'sent');
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, `https://graph.facebook.com/${META_GRAPH_VERSION}/1490596952559271/events`);
  assert.ok(!f.calls[0].url.includes('SECRET-TOKEN'));
  assert.equal(f.calls[0].init.method, 'POST');
  const sent = JSON.parse(f.calls[0].init.body);
  assert.equal(sent.access_token, 'SECRET-TOKEN');
  assert.equal(sent.test_event_code, 'TEST123');
  assert.equal(sent.data.length, 1);
  assert.equal(sent.data[0].event_id, 'AS24-26-ABC123');
});

test('send: no test code unless one is set', async () => {
  const f = fakeFetch(200);
  await sendPurchase(sale(), { pixelId: '1490596952559271', accessToken: 't' }, f.impl, NOW);
  assert.ok(!('test_event_code' in JSON.parse(f.calls[0].init.body)));
});

test('send: a refusal or a network error is reported, never thrown, and the log holds no token', async () => {
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args.join(' '));
  try {
    const refused = fakeFetch(400, { error: { code: 190, type: 'OAuthException', message: 'Invalid OAuth access token SECRET-TOKEN' } });
    assert.equal(await sendPurchase(sale(), { pixelId: '1490596952559271', accessToken: 'SECRET-TOKEN' }, refused.impl, NOW), 'refused');
    const broken = async () => { throw new TypeError('fetch failed'); };
    assert.equal(await sendPurchase(sale(), { pixelId: '1490596952559271', accessToken: 'SECRET-TOKEN' }, broken, NOW), 'failed');
  } finally {
    console.error = original;
  }
  assert.equal(logged.length, 2);
  assert.ok(logged[0].includes('190') && logged[0].includes('OAuthException'));
  assert.ok(logged.every((line) => !line.includes('SECRET-TOKEN') && !/jansen/i.test(line)));
});
