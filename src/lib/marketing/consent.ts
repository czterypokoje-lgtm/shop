/**
 * Marketing e-mail consent given in the shop's checkout.
 *
 * Telecommunicatiewet art. 11.7 lid 1: marketing e-mail needs consent given
 * beforehand, and the sender has to be able to prove it. So the order keeps who
 * (the order's own e-mail), when, from which address, and which wording was on
 * screen — the same four facts the CRM keeps for leads (consent_marketing,
 * consent_at, consent_ip, consent_text_version).
 *
 * The box starts unticked and only a literal `true` from the browser counts:
 * a missing field, "on", "true", 1 or anything else is no consent.
 *
 * Changing MARKETING_CONSENT_TEXT means bumping MARKETING_CONSENT_VERSION: the
 * proof is "this person agreed to these words", not to whatever is there now.
 * Pure module (no server-only import) so the checks can run it in plain Node.
 */

export const MARKETING_CONSENT_VERSION = 'shop-checkout-v1';

/** Exactly what the customer sees next to the box. */
export const MARKETING_CONSENT_TEXT =
  'Ja, mail mij af en toe over mijn sleutel: een herinnering voor een reservesleutel of een nieuwe batterij, en een vraag om een review. Afmelden kan altijd met één klik.';

export function marketingConsentGiven(value: unknown): boolean {
  return value === true;
}

export interface ConsentColumns {
  consent_marketing: true;
  consent_at: string;
  consent_text_version: string;
  consent_ip: string | null;
}

/**
 * The columns written on the order, or null when no consent was given — then
 * nothing is written and the database default (false) stands.
 */
export function consentColumns(value: unknown, ip: string | null, now: Date = new Date()): ConsentColumns | null {
  if (!marketingConsentGiven(value)) return null;
  return {
    consent_marketing: true,
    consent_at: now.toISOString(),
    consent_text_version: MARKETING_CONSENT_VERSION,
    // inet column: a header value like "unknown" would make the whole update fail.
    consent_ip: ip && /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : null,
  };
}
