/**
 * The checkout's step machine and field validation.
 *
 * Deliberately free of React and of any runtime import, for two reasons: the
 * only thing that may decide whether an order can be submitted is pure,
 * testable code, and scripts/check-checkout-steps.mjs runs this file directly
 * under `node --experimental-strip-types` the way check-fitment.mjs does.
 *
 * The messages say what to do, not what is wrong: "Vul uw postcode in als
 * 1234 AB" rather than "Ongeldige postcode". A customer who is told the format
 * fixes it; a customer who is told they failed leaves.
 */

export type StepId = 'contact' | 'bezorging' | 'controle';

export const STEP_ORDER: StepId[] = ['contact', 'bezorging', 'controle'];

export const STEP_TITLE: Record<StepId, string> = {
  contact: 'Uw contactgegevens',
  bezorging: 'Waar bezorgen wij?',
  controle: 'Controleren en betalen',
};

/** Short label for the progress indicator — the heading is the long form. */
export const STEP_SHORT: Record<StepId, string> = {
  contact: 'Contact',
  bezorging: 'Bezorgen',
  controle: 'Betalen',
};

export type FieldName =
  | 'firstname' | 'lastname' | 'email' | 'phone'
  | 'postcode' | 'housenumber' | 'street' | 'city'
  | 'kenteken'
  | 'sleutelcode';

/**
 * Which fields each step owns.
 *
 * The four address fields stay on one step on purpose. The unmerged
 * cro/shop-fixes branch fills straat and plaats from postcode + huisnummer via
 * /api/adres; splitting them over two steps would break that lookup the moment
 * it lands. Kenteken sits with them because both answer "what do we need to do
 * the job", and asking for a plate on the paying step is a surprise.
 *
 * 'controle' owns no fields: the step a customer commits money on shows what
 * they already entered, the costs and the legal terms, and nothing to fill in.
 */
export const STEP_FIELDS: Record<StepId, FieldName[]> = {
  contact: ['firstname', 'lastname', 'email', 'phone'],
  bezorging: ['postcode', 'housenumber', 'street', 'city', 'kenteken', 'sleutelcode'],
  controle: [],
};

/**
 * Both mirror src/app/api/checkout/route.ts, which has the last word. Keep
 * them identical: a form that accepts what the server then rejects sends the
 * customer back from the payment screen, which is worse than refusing early.
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const POSTCODE_NL = /^[1-9]\d{3}\s?[A-Za-z]{2}$/;
/** 1234 with no letters is Belgian; the server refuses it with its own message. */
const POSTCODE_BE = /^[1-9]\d{3}$/;

export interface StepContext {
  /** True when any line needs the vehicle: cutting, transferring or programming. */
  needsKenteken: boolean;
}

/**
 * The message for one field, or null when it is good enough to continue.
 * Never called while the customer is typing — only on blur and on advance.
 */
export function validateField(name: FieldName, raw: string, ctx: StepContext): string | null {
  const v = (raw ?? '').trim();

  switch (name) {
    case 'firstname':
      return v ? null : 'Vul uw voornaam in.';
    case 'lastname':
      return v ? null : 'Vul uw achternaam in, zoals die op het pakket moet komen.';
    case 'email':
      if (!v) return 'Vul uw e-mailadres in — daar sturen wij uw bestelbevestiging en track & trace naar.';
      return EMAIL.test(v) ? null : 'Vul uw e-mailadres in als naam@voorbeeld.nl.';
    case 'phone':
      // Optional, and left optional: the server does not require it either.
      return null;
    case 'postcode':
      if (!v) return 'Vul uw postcode in als 1234 AB.';
      if (POSTCODE_BE.test(v)) return 'Wij verzenden op dit moment alleen binnen Nederland. België volgt binnenkort.';
      return POSTCODE_NL.test(v) ? null : 'Vul uw postcode in als 1234 AB — vier cijfers en twee letters.';
    case 'housenumber':
      return v ? null : 'Vul uw huisnummer in, bijvoorbeeld 12 of 12B.';
    case 'street':
      return v ? null : 'Vul uw straatnaam in.';
    case 'city':
      return v ? null : 'Vul uw woonplaats in.';
    /* Optional: a customer who has only the plate is still served. */
    case 'sleutelcode':
      return null;
    case 'kenteken':
      if (!ctx.needsKenteken) return null;
      return v ? null : 'Vul uw kenteken in, bijvoorbeeld XX-123-X — daarmee bepalen wij het juiste sleutelprofiel.';
  }
}

export type FieldErrors = Partial<Record<FieldName, string>>;

/** Every message for one step. An empty object means the customer may continue. */
export function validateStep(
  step: StepId,
  values: Partial<Record<FieldName, string>>,
  ctx: StepContext
): FieldErrors {
  const errors: FieldErrors = {};
  for (const name of STEP_FIELDS[step]) {
    const message = validateField(name, values[name] ?? '', ctx);
    if (message) errors[name] = message;
  }
  return errors;
}

/** The first step whose fields do not pass, or null when the whole form is ready. */
export function firstInvalidStep(
  values: Partial<Record<FieldName, string>>,
  ctx: StepContext
): StepId | null {
  for (const step of STEP_ORDER) {
    if (Object.keys(validateStep(step, values, ctx)).length) return step;
  }
  return null;
}

/** Just enough of FormData to read a form, so a test can pass a plain object. */
export interface FieldSource {
  get(name: string): string | File | null;
}

/**
 * The body posted to /api/checkout.
 *
 * This is the single place the request is built, and it is built from the form
 * exactly as the one-step version built it — same keys, same order, same
 * joins. `street` is still straat + huisnummer because that is the one column
 * the orders table has, and `name` is now voornaam + achternaam joined the
 * same way, so the split fields (which autofill far better) do not change what
 * the server receives.
 */
export function buildPayload(fd: FieldSource, lines: unknown, company: string) {
  return {
    lines,
    company,
    name: `${fd.get('firstname') ?? ''} ${fd.get('lastname') ?? ''}`.trim(),
    email: fd.get('email'),
    phone: fd.get('phone'),
    street: `${fd.get('street') ?? ''} ${fd.get('housenumber') ?? ''}`.trim(),
    postcode: fd.get('postcode'),
    city: fd.get('city'),
    kenteken: fd.get('kenteken'),
    sleutelcode: fd.get('sleutelcode'),
  };
}
