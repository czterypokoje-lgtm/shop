'use client';

/**
 * The car the visitor last checked a part against.
 *
 * The fitment widget knew the make, the model, the year and — after a plate
 * lookup — the kenteken, and then threw all of it away when the page changed:
 * the basket stores a slug, a quantity and a service, and nothing else. So the
 * customer who confirmed on the product page that a key fits their 2008 Golf
 * arrived at checkout with no sign that anyone had ever asked, and typed their
 * plate again from scratch.
 *
 * Wrong-key orders are this shop's expensive mistake — a return, a refund and
 * a customer who now distrusts the fitment check. Carrying the answer forward
 * costs one localStorage key.
 *
 * Deliberately kept out of src/lib/cart.ts: the basket must stay a list of
 * what is bought. This is context about the buyer's car, it is advisory, and
 * losing it must never change what is charged.
 */

export const FITMENT_KEY = 'as24_car_v1';

export interface FitmentNote {
  make: string;
  model: string;
  /** 0 when the visitor never said. */
  year: number;
  /** Only present when the car came from a plate lookup. */
  kenteken?: string;
  /** The widget's own verdict, so checkout never upgrades a maybe to a yes. */
  verdict: 'fits' | 'no' | 'unknown';
}

export function readFitmentNote(): FitmentNote | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(FITMENT_KEY);
    if (!raw) return null;
    const n = JSON.parse(raw);
    if (!n || typeof n.make !== 'string' || !n.make) return null;
    return {
      make: n.make,
      model: typeof n.model === 'string' ? n.model : '',
      year: Number(n.year) || 0,
      kenteken: typeof n.kenteken === 'string' && n.kenteken ? n.kenteken : undefined,
      verdict: n.verdict === 'fits' || n.verdict === 'no' ? n.verdict : 'unknown',
    };
  } catch {
    return null;
  }
}

export function writeFitmentNote(note: FitmentNote): void {
  try {
    window.localStorage.setItem(FITMENT_KEY, JSON.stringify(note));
  } catch {
    // Private mode. The checkout simply shows no car, as it did before.
  }
}

/** "Volkswagen Golf (2008)" — what the customer is shown, never parsed back. */
export function describeCar(n: FitmentNote): string {
  return `${n.make} ${n.model}`.trim() + (n.year ? ` (${n.year})` : '');
}
