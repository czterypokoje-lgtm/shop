/**
 * The services, and what each one needs from the customer.
 *
 * Deliberately in a module of its own, with no 'use client' directive.
 *
 * They live next to the basket by rights, but src/lib/cart.ts is a client
 * module, and everything a server route imports from a client module comes
 * back as a client *reference* rather than the value — so
 * `SERVICE_OPTIONS.includes(...)` in the checkout route threw
 * "w.includes is not a function" and every order failed with a 500. Both
 * sides import this file directly and get the real objects.
 */

/**
 * What we do to the part before the customer gets it.
 *
 * A bare key is rarely what someone needs. Three things stand between the
 * article on the shelf and a key that opens a car, and each is work we do:
 *
 *   frezen      the blade is cut to the customer's sleutelcode (never from a kenteken)
 *   overzetten  the electronics move out of their old key into the new one
 *   programmeren the transponder is taught to the car — on the car itself
 *
 * In the buy box cutting and transfer are two tick boxes (two separate jobs);
 * underneath each basket line still carries one option, with 'cut_and_send'
 * for both. The technician does everything on location, so that one stays on
 * its own.
 */
export type ServiceOption = 'product_only' | 'cut_only' | 'send_in' | 'cut_and_send' | 'repair' | 'repair_and_cut' | 'mobile_tech';

/** Change a price here and every page, the basket and the order API follow. */
const CUT_PRICE = 19.95;
const REPAIR_PRICE = 49.95;

/**
 * Charged once per basket line, not per unit: one call-out or one parcel
 * covers every key on that line.
 *
 * PRICES TO CONFIRM WITH THE OFFICE. `send_in` and `mobile_tech` were already
 * in use; `cut_only` is new and set below what the transfer costs, because it
 * is the same postage with less work in the middle.
 */
export const SERVICE_SURCHARGE: Record<ServiceOption, number> = {
  product_only: 0,
  cut_only: CUT_PRICE,  // we cut the blade to the sleutelcode and post it
  send_in: 29.95,   // the customer posts the old key, we move its electronics into the new one
  cut_and_send: 49.9, // both: two separate jobs, so both prices
  repair: REPAIR_PRICE, // housings: the transfer is included, so never sold together with send_in
  repair_and_cut: Math.round((REPAIR_PRICE + CUT_PRICE) * 100) / 100,
  mobile_tech: 149, // technician comes out, cuts and programmes on location
};

export const SERVICE_LABEL: Record<ServiceOption, string> = {
  product_only: 'Alleen product',
  cut_only: 'Frezen op sleutelcode',
  send_in: 'Elektronica overzetten',
  cut_and_send: 'Frezen + elektronica overzetten',
  repair: 'Reparatie + elektronica overzetten',
  repair_and_cut: 'Reparatie + elektronica overzetten + frezen',
  mobile_tech: 'Monteur aan huis',
};

/** One line on the buy box, under the label. */
export const SERVICE_DESCRIPTION: Record<ServiceOption, string> = {
  product_only: 'U ontvangt het artikel zoals het is.',
  cut_only: 'U geeft uw sleutelcode door (security card of dealer), wij frezen de baard en sturen hem op.',
  send_in: 'U stuurt uw oude sleutel op, wij zetten de elektronica over in de nieuwe.',
  cut_and_send: 'Wij zetten de elektronica over én frezen de baard op uw sleutelcode.',
  repair: 'U stuurt uw oude sleutel op, wij zetten de elektronica en chip over en repareren losse of kapotte knoppen.',
  repair_and_cut: 'Wij repareren uw sleutel, zetten de elektronica over én frezen de baard op uw sleutelcode.',
  mobile_tech: 'Wij komen naar uw auto, frezen de sleutel en leren hem in.',
};

/** Where a customer can choose either one: what the extra money buys. */
export const REPAIR_VS_TRANSFER = 'Overzetten: uw elektronica en chip gaan over zoals ze zijn. Reparatie: wij zetten ze over en repareren ook losse of kapotte knoppen.';

/** What we have to ask for before this service can be carried out. */
/*
 * cut: we cut a blade for this service, so the customer must give the
 * sleutelcode. A kenteken is not a code and cannot become one (owner's rule,
 * confirmed 2026-11-10 and 2026-11-25); it only tells us the key profile.
 * The technician decodes the lock at the car, so mobile_tech needs no code.
 */
export const SERVICE_NEEDS: Record<ServiceOption, { kenteken: boolean; oldKey: boolean; cut: boolean }> = {
  product_only: { kenteken: false, oldKey: false, cut: false },
  cut_only: { kenteken: true, oldKey: false, cut: true },
  send_in: { kenteken: true, oldKey: true, cut: false },
  cut_and_send: { kenteken: true, oldKey: true, cut: true },
  repair: { kenteken: true, oldKey: true, cut: false },
  repair_and_cut: { kenteken: true, oldKey: true, cut: true },
  mobile_tech: { kenteken: true, oldKey: false, cut: false },
};

/** What an order waits for before it can leave. null: plain articles, so the same-day promise holds. One parcel, so one service holds up everything. */
export type ShipWait = 'technician' | 'old_key' | 'work' | null;
export function shipWait(services: (ServiceOption | undefined)[]): ShipWait {
  if (services.includes('mobile_tech')) return 'technician';
  if (services.some((s) => s && SERVICE_NEEDS[s]?.oldKey)) return 'old_key';
  return services.some((s) => s && s !== 'product_only') ? 'work' : null;
}

export const SERVICE_OPTIONS: ServiceOption[] = [
  'product_only',
  'cut_only',
  'send_in',
  'cut_and_send',
  'repair',
  'repair_and_cut',
  'mobile_tech',
];

/**
 * Which services are on offer for which kind of article.
 *
 * Offering all four everywhere would be worse than offering none: there is
 * nothing to transfer into a battery, nothing to programme on a blade, and a
 * customer who pays €149 for a technician to fit a rubber button pad has been
 * sold something we should not have listed.
 */
const SERVICES_BY_CATEGORY: Record<string, ServiceOption[]> = {
  afstandsbedieningen: ['product_only', 'cut_only', 'send_in', 'mobile_tech'],
  'smart-keys': ['product_only', 'send_in', 'mobile_tech'],
  behuizingen: ['product_only', 'cut_only', 'send_in', 'repair', 'repair_and_cut'],
  printplaten: ['product_only', 'send_in', 'mobile_tech'],
  transponders: ['product_only', 'mobile_tech'],
  'universal-remotes': ['product_only', 'mobile_tech'],
  noodsleutels: ['product_only', 'cut_only'],
  sleutelbaarden: ['product_only', 'cut_only'],
  'overige-sleutels': ['product_only', 'cut_only', 'send_in', 'mobile_tech'],
  /* The categories the 2026 catalogue rebuild introduced. */
  transpondersleutels: ['product_only', 'cut_only', 'send_in', 'mobile_tech'],
  'sleutels-zonder-chip': ['product_only', 'cut_only'],
  motorsleutels: ['product_only', 'cut_only'],
  // A house or cabinet key is cut, never programmed, and there is nothing in
  // it to transfer.
  woningsleutels: ['product_only', 'cut_only'],
};

/** The services this product can be bought with. Always at least the article. */
/** Cutting and transfer are per key; a technician call-out is one visit. */
export const serviceTotal = (s: ServiceOption, quantity: number) =>
  s === 'mobile_tech' ? SERVICE_SURCHARGE[s] : SERVICE_SURCHARGE[s] * quantity;

/** Keys people carry and their housings: the ones a second copy makes sense for. */
const SECOND_KEY = new Set(['afstandsbedieningen', 'smart-keys', 'transpondersleutels', 'noodsleutels', 'behuizingen']);
export const secondNoun = (category: string | null | undefined) => (category === 'behuizingen' ? { one: 'behuizing', many: 'behuizingen' } : { one: 'sleutel', many: 'sleutels' });
export const sellsSecondKey = (category: string | null | undefined) => SECOND_KEY.has(category ?? '');

/**
 * 15% off every second key on a line (the same article with the same service).
 * Both travel in one parcel, so the postage of the second order pays for it.
 * Checked on 18 December 2026 against the live prices and A-Key purchase prices
 * of all 703 articles this applies to: two on one order leave at least €27 ex btw.
 */
export const SECOND_KEY_PERCENT = 15;

/** What comes off a line, incl. btw. Used by the basket and by the order API, so both charge the same. */
/**
 * One loose cell out of a pack of ten (`<slug>--los`), offered beside a key.
 * Alone it does not pay for its own parcel, so a basket needs something else in it.
 */
export const LOOSE = '--los';
export const onlyLoose = (lines: { slug: string }[]) => lines.length > 0 && lines.every((l) => l.slug.endsWith(LOOSE));
export const LOOSE_REFUSAL = 'Een losse batterij verzenden wij alleen samen met een ander artikel. Voeg een sleutel toe of kies een verpakking van 10 stuks.';

export const secondKeyDiscount = (category: string | null | undefined, unitPrice: number, quantity: number) =>
  sellsSecondKey(category) ? (Math.round(unitPrice * SECOND_KEY_PERCENT) / 100) * Math.floor(quantity / 2) : 0;

/**
 * Whether "2 sleutels" may be shown and sold for this article. An article that is
 * itself a set of keys is not "1 sleutel", and with one left there is no second.
 * `stock` null means not tracked.
 */
export const offersSecondKey = (category: string | null | undefined, title: string, stock: number | null) =>
  sellsSecondKey(category) && !/\bset van\b/i.test(title) && (stock == null || stock >= 2);

export function servicesFor(category: string | null | undefined): ServiceOption[] {
  const list = SERVICES_BY_CATEGORY[category ?? ''] ?? ['product_only'];
  // Cutting and transfer are two separate jobs; where both exist, both together can be ordered.
  return list.includes('cut_only') && list.includes('send_in') ? [...list, 'cut_and_send'] : list;
}
