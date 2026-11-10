// node scripts/check-checkout-steps.mjs
//
// The checkout step machine, checked. This repo has no vitest, jest or
// playwright, so this follows scripts/check-fitment.mjs: node:assert against
// the real module, run by hand or in CI with one command.
//
// Three things must hold, and the third is the one that matters:
//   1. a step with a bad or missing field does not let the customer past;
//   2. going back does not throw away what was typed;
//   3. the body posted to /api/checkout is shaped exactly as the one-step
//      form shaped it. The step layer is allowed to change the screens. It is
//      not allowed to change the order.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  STEP_ORDER, STEP_FIELDS,
  validateField, validateStep, firstInvalidStep, buildPayload,
} from '../src/lib/checkoutSteps.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { needsKenteken: false };
const plateCtx = { needsKenteken: true };

/* ── 1. advancing with invalid input is blocked ─────────────────────────── */

// Empty contact step: nothing may pass.
assert.deepEqual(Object.keys(validateStep('contact', {}, ctx)).sort(), ['email', 'firstname', 'lastname']);

// A plausible-looking address that is not one.
assert.ok(validateField('email', 'jan', ctx), 'an address without @ is refused');
assert.ok(validateField('email', 'jan@example', ctx), 'no dotted domain is refused');
assert.equal(validateField('email', 'jan@example.nl', ctx), null);

// Dutch postcode, in the formats people actually type.
assert.equal(validateField('postcode', '1011 AB', ctx), null);
assert.equal(validateField('postcode', '1011ab', ctx), null, 'no space, lowercase');
assert.ok(validateField('postcode', '0111 AB', ctx), 'no Dutch postcode starts with 0');
assert.ok(validateField('postcode', '101 AB', ctx), 'three digits');
assert.ok(validateField('postcode', '1011', ctx), 'four digits alone is Belgian');
assert.match(validateField('postcode', '1011', ctx), /Nederland/, 'and says so');

// Telephone is optional — the server does not require it either.
assert.equal(validateField('phone', '', ctx), null);

// Kenteken only when a line needs the vehicle.
assert.equal(validateField('kenteken', '', ctx), null, 'not asked for a plain product order');
assert.ok(validateField('kenteken', '', plateCtx), 'asked when a key is cut or programmed');
assert.equal(validateField('kenteken', 'XX-123-X', plateCtx), null);

// A complete contact step passes; one empty field still blocks it.
const contact = { firstname: 'Jan', lastname: 'de Vries', email: 'jan@example.nl', phone: '' };
assert.deepEqual(validateStep('contact', contact, ctx), {});
assert.deepEqual(Object.keys(validateStep('contact', { ...contact, lastname: '  ' }, ctx)), ['lastname'],
  'whitespace is not a surname');

// The review step owns no fields, so it can never block on its own.
assert.deepEqual(validateStep('controle', {}, plateCtx), {});

// Submitting from the last step with an earlier step unfinished sends the
// customer back to that step, not to the payment provider.
const address = { postcode: '1011 AB', housenumber: '12B', street: 'Dorpsstraat', city: 'Amsterdam' };
assert.equal(firstInvalidStep({ ...contact, ...address }, ctx), null, 'a finished form is ready');
assert.equal(firstInvalidStep({ ...address }, ctx), 'contact', 'back to the missing contact step');
assert.equal(firstInvalidStep({ ...contact }, ctx), 'bezorging', 'back to the missing address');
assert.equal(firstInvalidStep({ ...contact, ...address }, plateCtx), 'bezorging', 'a missing plate blocks too');

/* ── 2. going back preserves data ───────────────────────────────────────── */

// Every field lives on exactly one step, and the validator knows all of them.
// A field added to the form but forgotten here would never be checked.
const owned = STEP_ORDER.flatMap((s) => STEP_FIELDS[s]);
assert.equal(new Set(owned).size, owned.length, 'no field belongs to two steps');
assert.deepEqual(
  [...owned].sort(),
  ['city', 'email', 'firstname', 'housenumber', 'kenteken', 'lastname', 'phone', 'postcode', 'sleutelcode', 'street'],
  'the step map covers every field the payload reads'
);

/*
 * Data survives a back-and-forth because the inputs are never unmounted: all
 * three steps sit in one <form> and the inactive ones carry `hidden`. That is
 * a property of the DOM, and there is no DOM test environment in this repo, so
 * it is guarded at the source instead. Conditional rendering here would throw
 * away a half-filled address the moment someone pressed Vorige.
 */
const form = readFileSync(join(root, 'src/components/webshop/CheckoutForm.tsx'), 'utf8');
for (const step of STEP_ORDER) {
  assert.ok(
    form.includes(`hidden={step !== '${step}'}`),
    `step "${step}" must be hidden, never unmounted — otherwise Vorige loses what was typed`
  );
}
assert.ok(
  !/\{\s*step === '[a-z]+'\s*&&/.test(form),
  'no step may be conditionally rendered: its fields would be destroyed and the payload would lose them'
);
// Hidden required fields deadlock native validation silently, so the form
// must opt out of it and lean on validateStep() alone.
assert.ok(form.includes('noValidate'), 'the form must not use native validation alongside hidden steps');
// And the CSS has to repeat [hidden], because .card sets display: grid.
const css = readFileSync(join(root, 'src/components/webshop/CheckoutForm.module.css'), 'utf8');
assert.match(css, /\.panel\[hidden\]\s*\{\s*display:\s*none/, 'an author display: grid beats the UA [hidden] rule');

/* ── 3. the payload is shaped exactly as the one-step form shaped it ────── */

/*
 * Copied from src/components/webshop/CheckoutForm.tsx at origin/main 7323ec9,
 * which is the code currently taking real payments:
 *
 *   body: JSON.stringify({
 *     lines, company: honeypot,
 *     name: fd.get('name'), email: fd.get('email'), phone: fd.get('phone'),
 *     street: `${fd.get('street') ?? ''} ${fd.get('housenumber') ?? ''}`.trim(),
 *     postcode: fd.get('postcode'), city: fd.get('city'), kenteken: fd.get('kenteken'),
 *   })
 */
const OLD_KEYS = ['lines', 'company', 'name', 'email', 'phone', 'street', 'postcode', 'city', 'kenteken'];

/*
 * Plus one, deliberately: 'sleutelcode' was added when the key code was finally
 * given a field, a payload slot and a column (migration 0080). The old keys are
 * still asserted exactly, in order, so the refactor-changed-nothing guarantee
 * holds for everything that existed before; the new field is additive and the
 * server reads it alongside the rest.
 */
const KEYS = [...OLD_KEYS, 'sleutelcode'];

/** A stand-in for FormData: absent controls answer null, exactly as it does. */
const fakeForm = (fields) => ({ get: (n) => (n in fields ? fields[n] : null) });

const lines = [{ slug: 'opel-astra-sleutel', quantity: 2, service: 'mobile_tech' }];
const full = buildPayload(
  fakeForm({
    firstname: 'Jan', lastname: 'de Vries',
    email: 'jan@example.nl', phone: '0612345678',
    street: 'Dorpsstraat', housenumber: '12B',
    postcode: '1011 AB', city: 'Amsterdam', kenteken: 'XX-123-X', sleutelcode: 'K4 2187',
  }),
  lines,
  ''
);

// Same keys, in the same order. Key order is not functionally load-bearing,
// but a diff in it is the cheapest signal that the body was rebuilt by hand.
assert.deepEqual(Object.keys(full), KEYS, 'the request body must carry exactly the old keys, in order');

assert.deepEqual(full, {
  lines,
  company: '',
  name: 'Jan de Vries',
  email: 'jan@example.nl',
  phone: '0612345678',
  street: 'Dorpsstraat 12B',
  postcode: '1011 AB',
  city: 'Amsterdam',
  kenteken: 'XX-123-X',
  sleutelcode: 'K4 2187',
});

// The street column still gets straat + huisnummer joined by one space, which
// is the only shape src/app/api/checkout/route.ts stores.
assert.equal(
  buildPayload(fakeForm({ street: 'Dorpsstraat', housenumber: '12B' }), [], '').street,
  'Dorpsstraat 12B'
);
// Voornaam + achternaam joined the same way. The split exists so the browser
// can autofill given-name and family-name; the server still receives one name.
assert.equal(buildPayload(fakeForm({ firstname: 'Jan', lastname: 'de Vries' }), [], '').name, 'Jan de Vries');

// An absent control answers null, not "". The kenteken input is only rendered
// when a line needs it, and the old form sent null in exactly that case.
const noPlate = buildPayload(fakeForm({ email: 'jan@example.nl' }), [], '');
assert.equal(noPlate.kenteken, null, 'no kenteken input means kenteken: null, as before');
assert.equal(noPlate.phone, null);
assert.equal(noPlate.street, '', 'two absent halves join to an empty string, as before');

// A tripped honeypot still travels in `company`, which the route answers 200 to.
assert.equal(buildPayload(fakeForm({}), [], 'Acme BV').company, 'Acme BV');

// Nothing else may be added: the route reads a fixed set and ignores the rest,
// so a stray key is a silent promise to the customer that is never kept.
assert.equal(Object.keys(full).length, KEYS.length, 'no extra keys — the server would ignore them');

console.log('checkout steps ok');
