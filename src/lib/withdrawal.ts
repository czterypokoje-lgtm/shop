/**
 * The withdrawal function ("herroepingsknop", art. 11a Directive 2011/83/EU,
 * BW 6:230oa): what a statement made through /herroepen must contain, checked
 * the same way in the browser (step 1) and in /api/herroepen.
 *
 * No imports on purpose: the form and the route handler share it, and nothing
 * here may decide that a withdrawal is not allowed. Only "is the statement
 * complete enough to act on" is checked — whether the order exists, is still
 * inside the fourteen days or was made to order is for the office to judge
 * afterwards, never a reason to refuse the submission.
 */

export interface WithdrawalStatement {
  orderNumber: string;
  email: string;
  name: string;
  /** True when the whole order is withdrawn; `items` is then optional. */
  wholeOrder: boolean;
  items: string;
  /** Optional: asking for a reason is not allowed, offering the field is. */
  reason: string;
}

export type WithdrawalField = 'orderNumber' | 'email' | 'name' | 'items';

export type WithdrawalCheck =
  | { ok: true; value: WithdrawalStatement }
  | { ok: false; errors: Partial<Record<WithdrawalField, string>> };

export const WITHDRAWAL_LIMITS = { orderNumber: 40, email: 160, name: 120, items: 1000, reason: 1000 } as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const text = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';

/**
 * AS24-26-K7Q2XM is stored upper case with its dashes; "as24 26 k7q2xm" or
 * "AS2426K7Q2XM" is put back in that shape. Anything else the customer types
 * (an order date, a mistyped number) is kept as typed, upper-cased: it is
 * still a valid statement, it just will not match an order.
 */
export function normalizeOrderNumber(v: unknown): string {
  const typed = text(v, WITHDRAWAL_LIMITS.orderNumber).toUpperCase().replace(/\s+/g, ' ');
  const m = typed.replace(/[\s-]+/g, '').match(/^AS24(\d{2})([A-Z0-9]{6})$/);
  return m ? `AS24-${m[1]}-${m[2]}` : typed;
}

export function checkWithdrawal(input: Record<string, unknown>): WithdrawalCheck {
  const value: WithdrawalStatement = {
    orderNumber: normalizeOrderNumber(input.orderNumber),
    email: text(input.email, WITHDRAWAL_LIMITS.email),
    name: text(input.name, WITHDRAWAL_LIMITS.name),
    wholeOrder: input.wholeOrder === true || input.wholeOrder === 'true' || input.wholeOrder === 'on',
    items: text(input.items, WITHDRAWAL_LIMITS.items),
    reason: text(input.reason, WITHDRAWAL_LIMITS.reason),
  };

  const errors: Partial<Record<WithdrawalField, string>> = {};
  if (!value.orderNumber) errors.orderNumber = 'Vul uw bestelnummer in (of, als u het niet heeft, de besteldatum).';
  if (!value.email) errors.email = 'Vul het e-mailadres in waarop u de bevestiging wilt ontvangen.';
  else if (!EMAIL.test(value.email)) errors.email = 'Controleer uw e-mailadres.';
  if (!value.name) errors.name = 'Vul uw naam in.';
  if (!value.wholeOrder && !value.items) errors.items = 'Kies "hele bestelling" of noem de artikelen die u herroept.';

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

/** What is withdrawn, in one line: for the e-mails and the database. */
export const withdrawnItems = (s: Pick<WithdrawalStatement, 'wholeOrder' | 'items'>): string =>
  s.wholeOrder ? (s.items ? `hele bestelling (${s.items})` : 'hele bestelling') : s.items;

/** "maandag 23 november 2026 om 14:05:09" — Dutch time, whatever the server's zone. */
export function formatAmsterdam(date: Date): string {
  return new Intl.DateTimeFormat('nl-NL', {
    timeZone: 'Europe/Amsterdam',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}
