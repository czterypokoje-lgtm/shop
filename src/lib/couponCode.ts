import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { couponEmail, isPersonalCode } from '@/lib/coupon';
import { unsubscribeSecret } from '@/lib/marketing/unsubscribeToken';
import { rateLimitConfigured } from '@/lib/rateLimit';
import { reviewsDb } from '@/lib/reviews';

/**
 * WELKOM-7K3QXM9P: an HMAC of the address it was given to. Nothing is stored to
 * issue one, it cannot be guessed, and it does nothing on a coupon site,
 * because it only works with the same e-mail address at the checkout.
 *
 * It goes out by mail and nowhere else: having the code is what shows that the
 * inbox is the customer's own.
 */
const secret = () => process.env.REVIEW_SECRET || process.env.ORDER_WEBHOOK_SECRET || '';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * False leaves the offer off the page. Without the limiter the form would mail
 * anyone as often as somebody likes; without the link secret a mail would have
 * no unsubscribe link, which the text next to the button promises.
 */
export const couponReady = (): boolean =>
  Boolean(secret() && unsubscribeSecret().length >= 16 && process.env.RESEND_API_KEY && reviewsDb())
  && (rateLimitConfigured || process.env.NODE_ENV !== 'production');

/** Null without a secret: then no code is issued and none is accepted. */
export function couponCode(email: string): string | null {
  if (!secret()) return null;
  const mac = createHmac('sha256', secret()).update(`coupon:v1:${couponEmail(email)}`).digest();
  return `WELKOM-${Array.from(mac.subarray(0, 8), (b) => ALPHABET[b % ALPHABET.length]).join('')}`;
}

/** "welkom 7k3qxm9p" and "WELKOM-7K3QXM9P" are the same code to a customer. */
const bare = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

const belongsTo = (email: string, code: string): boolean => {
  const want = bare(couponCode(email) ?? '');
  const given = bare(code);
  return want !== '' && want.length === given.length && timingSafeEqual(Buffer.from(want), Buffer.from(given));
};

/** SHA-256 of each KLANT code without the dash (this repository is public). One line per code; each works for one paid order. */
const PERSONAL_CODES = new Set([
  '65654ec4a8d87e63dbeb1cc43a8987c0c71ea1e7c95f660f8924078c386bf6ad', // 2026-12-16
]);

async function personalRefusal(code: string): Promise<keyof typeof COUPON_REFUSAL | null> {
  if (!PERSONAL_CODES.has(createHash('sha256').update(bare(code)).digest('hex'))) return 'wrong';
  const db = reviewsDb();
  if (!db) return 'unavailable';
  const { data, error } = await db.from('orders').select('id')
    .contains('items', JSON.stringify([{ couponCode: bare(code) }]))
    .not('status', 'in', '(pending,cancelled)').limit(1);
  if (error) { console.error('Coupon check failed', error.code); return 'unavailable'; }
  return data?.length ? 'used' : null;
}

/** What is kept on the order line for a personal code, so it cannot be used twice. */
export const personalCodeMark = (code: string) => (isPersonalCode(code) ? { couponCode: bare(code) } : {});

export const COUPON_REFUSAL = {
  wrong: 'Deze kortingscode klopt niet. Controleer of u hem goed heeft overgenomen.',
  unknown: 'Deze kortingscode hoort niet bij dit e-mailadres. Gebruik het adres waarop u de code heeft ontvangen.',
  used: 'Deze kortingscode is al gebruikt.',
  unavailable: 'Wij kunnen de kortingscode nu niet controleren. Probeer het zo opnieuw.',
} as const;

/** Null when the code may be used; otherwise why not. An unpaid or cancelled order does not use it up. */
export async function couponRefusal(email: string, code: string): Promise<keyof typeof COUPON_REFUSAL | null> {
  if (isPersonalCode(code)) return personalRefusal(code);
  if (!belongsTo(email, code)) return 'unknown';
  const db = reviewsDb();
  if (!db) return 'unavailable';
  // Wide enough for every way of writing this address; which ones are really the same is decided below.
  const [local, domain] = couponEmail(email).split('@');
  const exact = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
  const { data, error } = await db
    .from('orders')
    .select('email, items')
    .ilike('email', domain === 'gmail.com' ? `${exact(local[0])}%@g%mail.com` : `${exact(local)}%@${exact(domain)}`)
    .not('status', 'in', '(pending,cancelled)');
  if (error) { console.error('Coupon check failed', error.code); return 'unavailable'; }
  const used = (data ?? []).some((o) => couponEmail(String(o.email ?? '')) === couponEmail(email) && Array.isArray(o.items) && o.items.some((i: { coupon?: number }) => Number(i?.coupon) > 0));
  return used ? 'used' : null;
}
