/**
 * Ordering as a company: name, KvK number (Belgium: ondernemingsnummer),
 * btw number and the buyer's own reference.
 *
 * Kept as one line in the order's internal_note, which the office already sees
 * in the CRM and which the retention job already clears, so no column was
 * needed. The invoice has its own client_btw; the KvK number and the reference
 * go into its notes.
 */
export interface Company { name: string; kvk: string; btw: string | null; reference: string | null }

const text = (v: unknown, max: number) =>
  // "|" separates the parts of the note and a line break would start a new one.
  typeof v === 'string' ? v.replace(/[|\p{C}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim() : '';
const bare = (v: unknown) => text(v, 40).replace(/[\s.-]/g, '').toUpperCase();

const KVK = { NL: /^\d{8}$/, BE: /^[01]\d{9}$/ };
const BTW = /^(NL\d{9}B\d{2}|BE[01]\d{9})$/;

/** null: a private order. A string: what the customer has to correct. */
export function parseCompany(v: unknown, country: 'NL' | 'BE'): Company | string | null {
  if (!v || typeof v !== 'object') return null;
  const b = v as Record<string, unknown>;
  const name = text(b.name, 120);
  if (!name) return 'Vul uw bedrijfsnaam in';
  const kvk = bare(b.kvk).replace(/^BE/, '');
  if (!KVK[country].test(kvk)) {
    return country === 'BE' ? 'Controleer uw ondernemingsnummer (10 cijfers, bijv. 0123.456.789)' : 'Controleer uw KvK-nummer (8 cijfers)';
  }
  const btw = bare(b.btw);
  if (btw && !BTW.test(btw)) return 'Controleer uw btw-nummer (bijv. NL123456789B01 of BE0123456789) of laat het leeg';
  return { name, kvk, btw: btw || null, reference: text(b.reference, 60) || null };
}

export const companyNote = (c: Company) =>
  [`Zakelijk: ${c.name}`, `KvK ${c.kvk}`, c.btw && `Btw ${c.btw}`, c.reference && `Referentie ${c.reference}`].filter(Boolean).join(' | ');

export function readCompany(note: string | null | undefined): Company | null {
  const line = note?.split('\n').find((l) => l.startsWith('Zakelijk: '));
  if (!line) return null;
  const [name, ...rest] = line.slice('Zakelijk: '.length).split(' | ');
  const part = (key: string) => rest.find((p) => p.startsWith(`${key} `))?.slice(key.length + 1).trim() || null;
  return { name: name.trim(), kvk: part('KvK') ?? '', btw: part('Btw'), reference: part('Referentie') };
}

const INVOICE_KVK = /^KvK klant: (\d{8,10})\. /;
export const invoiceNote = (c: Company) => `KvK klant: ${c.kvk}. ${c.reference ? `Uw referentie: ${c.reference}. ` : ''}`;
/** The KvK number belongs with the customer's address on the invoice, not in the small print. */
export function splitInvoiceNotes(notes: string | null): { kvk: string | null; notes: string | null } {
  const m = notes?.match(INVOICE_KVK);
  return { kvk: m?.[1] ?? null, notes: m ? notes!.slice(m[0].length) : notes };
}
