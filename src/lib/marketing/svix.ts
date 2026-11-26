import { createHmac, timingSafeEqual } from 'crypto';
import type { SuppressionReason } from './flows';

/**
 * Resend signs its webhooks the Svix way: HMAC-SHA256 over
 * "<svix-id>.<svix-timestamp>.<raw body>" with the base64 part of the
 * "whsec_…" secret as key; the svix-signature header holds one or more
 * "v1,<base64>" values separated by spaces. Done by hand here so the shop does
 * not take a dependency for twenty lines, and so the checks can prove a forged
 * or stale call is refused.
 */

const TOLERANCE_SECONDS = 5 * 60;

export function svixSign(secret: string, id: string, timestamp: string, body: string): string {
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  return createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest('base64');
}

export function svixVerify(
  secret: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  body: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): boolean {
  const { id, timestamp, signature } = headers;
  if (!secret || !id || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > TOLERANCE_SECONDS) return false;
  const want = Buffer.from(svixSign(secret, id, timestamp, body));
  return signature.split(' ').some((part) => {
    const [version, sig] = part.split(',');
    if (version !== 'v1' || !sig) return false;
    const got = Buffer.from(sig);
    return got.length === want.length && timingSafeEqual(got, want);
  });
}

/**
 * What a Resend event means for the suppression list, or null for events that
 * change nothing. A temporary bounce is not a reason to stop mailing someone.
 */
export function suppressionFromEvent(event: unknown): { email: string; reason: SuppressionReason } | null {
  const e = event as { type?: string; data?: { to?: string[] | string; bounce?: { type?: string } } };
  const to = Array.isArray(e?.data?.to) ? e.data.to[0] : e?.data?.to;
  if (typeof to !== 'string' || !to.includes('@')) return null;
  if (e.type === 'email.complained') return { email: to, reason: 'complained' };
  if (e.type === 'email.bounced') {
    const kind = (e.data?.bounce?.type ?? '').toLowerCase();
    // Resend reports "Permanent" / "Transient"; when it does not say, a bounce is treated as permanent.
    return kind && kind !== 'permanent' ? null : { email: to, reason: 'bounced' };
  }
  return null;
}

export const EVENT_TYPES = ['delivered', 'opened', 'clicked', 'bounced', 'complained', 'delivery_delayed'] as const;

/** The parts of a Resend event the funnel needs; null for event types we do not track. */
export function marketingEventFromPayload(event: unknown): { type: string; email: string | null; providerId: string | null; url: string | null; occurredAt: string } | null {
  const e = event as { type?: string; created_at?: string; data?: { email_id?: string; to?: string[] | string; created_at?: string; click?: { link?: string; timestamp?: string }; open?: { timestamp?: string } } };
  const type = (e?.type ?? '').replace(/^email\./, '');
  if (!(EVENT_TYPES as readonly string[]).includes(type)) return null;
  const to = Array.isArray(e.data?.to) ? e.data?.to[0] : e.data?.to;
  const when = e.data?.click?.timestamp ?? e.data?.open?.timestamp ?? e.created_at ?? new Date().toISOString();
  return {
    type,
    email: typeof to === 'string' && to.includes('@') ? to : null,
    providerId: typeof e.data?.email_id === 'string' ? e.data.email_id : null,
    url: typeof e.data?.click?.link === 'string' ? e.data.click.link.slice(0, 500) : null,
    occurredAt: Number.isNaN(Date.parse(when)) ? new Date().toISOString() : new Date(when).toISOString(),
  };
}
