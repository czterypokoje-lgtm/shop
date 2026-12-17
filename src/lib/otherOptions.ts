import type { CatalogProduct } from './catalog';
import { fitmentVerdict } from './fitment';
import { isConsumerProduct } from './focus';

/*
 * What else a driver can look at after the parts listed for their car.
 *
 * The supplier names car models for remotes and housings, hardly ever for a
 * plain transponder key: "for Fiat", blade SIP22, and that is all. Those keys
 * never reached the Fiat Panda list. Here they do, each with the reason it is
 * shown, and never as a confirmed fit.
 */
export type Why = { blade: string } | 'make' | 'years';

/** Mechanical keys: the blade decides, the electronics do not. */
const BLADE_ONLY = ['transpondersleutels', 'noodsleutels', 'sleutelbaarden', 'sleutels-zonder-chip'];
const WHOLE = ['transpondersleutels', 'afstandsbedieningen', 'smart-keys', 'behuizingen', 'noodsleutels'];

/** "SIP22DT" and "SIP22" are one profile. A blank's profile is only in the supplier's own code. */
const profile = (p: CatalogProduct) =>
  (p.blade ?? (BLADE_ONLY.includes(p.category ?? '') ? p.supplierCode : null))?.toUpperCase().match(/\b[A-Z]{2,3}\d{1,3}/)?.[0] ?? null;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * `catalog` is everything the supplier lists, sold out or not: a sold-out
 * remote for the Panda still tells which blade the Panda has.
 */
export function otherOptions<T extends CatalogProduct>(
  forSale: T[],
  catalog: CatalogProduct[],
  shown: T[],
  car: { make: string; model: string; year: number }
): { product: T; why: Why }[] {
  const listed = (p: CatalogProduct) => p.fitment.some((f) => same(f.make, car.make) && f.model && same(f.model, car.model));
  const blades = new Set(
    catalog.filter((p) => listed(p) && fitmentVerdict(car, p.fitment, {}) !== 'no').map(profile).filter(Boolean)
  );
  const taken = new Set(shown.map((p) => p.slug));

  const why = (p: T): Why | null => {
    if (taken.has(p.slug) || !isConsumerProduct(p) || !p.makes.some((m) => same(m, car.make))) return null;
    const blade = profile(p);
    const otherModelsOnly = p.fitment.some((f) => same(f.make, car.make) && f.model);
    if (blade && blades.has(blade) && (BLADE_ONLY.includes(p.category ?? '') || !otherModelsOnly)) return { blade };
    if (listed(p)) return 'years';
    // Made for other models of this make: not an option for this car.
    if (otherModelsOnly || !WHOLE.includes(p.category ?? '')) return null;
    // We know this car's blade, and this key has another one.
    if (blade && blades.size) return null;
    return 'make';
  };
  // Same blade first, then this make, then this model in other years; within that the make's own parts first.
  const kind = (p: T) => (WHOLE.indexOf(p.category ?? '') + 1) || 99;
  const rank = (w: Why) => (typeof w === 'object' ? 0 : w === 'make' ? 1 : 2);
  return forSale
    .flatMap((product) => { const w = why(product); return w ? [{ product, why: w }] : []; })
    .sort((a, b) => rank(a.why) - rank(b.why)
      || Number(!same(a.product.makes[0], car.make)) - Number(!same(b.product.makes[0], car.make))
      || kind(a.product) - kind(b.product));
}
