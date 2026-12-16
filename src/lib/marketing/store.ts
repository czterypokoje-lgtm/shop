import 'server-only';
import { reviewsDb as serviceDb } from '@/lib/reviews';
import type { ConsentColumns } from './consent';
import type { FlowId, LeadRow, OrderRow, Snapshot, SuppressionReason } from './flows';
import { normalEmail, parseRef, unsubscribeSecret, unsubscribeTokenValid } from './unsubscribeToken';

/**
 * Database side of e-mail marketing, with the service-role key (same client as
 * the reviews). Tables and columns come from supabase/0081_marketing_consent.sql.
 *
 * Before that file has run:
 *   - the checkout still works; a ticked box is logged as lost, not stored;
 *   - unsubscribing still switches consent off where the column exists, but
 *     cannot write the suppression list and says so on the page;
 *   - loadSnapshot throws, so the runner sends nothing (no suppression list
 *     to check = no marketing mail).
 */

const MISSING = ['42703', 'PGRST204', '42P01', 'PGRST205'];
const missing = (e: { code?: string } | null) => Boolean(e?.code && MISSING.includes(e.code));
/** For ilike: an address may contain "_" or "%", which LIKE would read as wildcards. */
const likeExact = (email: string) => normalEmail(email).replace(/[\\%_]/g, (c) => `\\${c}`);

export async function recordOrderConsent(orderId: string, cols: ConsentColumns | null): Promise<void> {
  if (!cols) return;
  const db = serviceDb();
  if (!db) return;
  const { error } = await db.from('orders').update(cols).eq('id', orderId);
  if (error) {
    console.error(
      missing(error)
        ? 'Marketing consent NOT stored: run supabase/0081_marketing_consent.sql (orders.consent_* columns missing)'
        : 'Marketing consent NOT stored',
      orderId,
      error.code
    );
  }
}

/** Adds an address to the suppression list. Never downgrades: a complaint stays a complaint. */
export async function suppress(email: string, reason: SuppressionReason, source: string): Promise<boolean> {
  const db = serviceDb();
  if (!db) return false;
  const { error } = await db
    .from('marketing_suppressions')
    .upsert([{ email: normalEmail(email), reason, source }], { onConflict: 'email', ignoreDuplicates: true });
  if (error) console.error('Suppression not stored', reason, source, error.code);
  // The address is also no longer "consented" anywhere it was.
  await switchOffConsent(email);
  return !error;
}

async function switchOffConsent(email: string): Promise<void> {
  const db = serviceDb();
  if (!db) return;
  const pattern = likeExact(email);
  const results = await Promise.all([
    db.from('orders').update({ consent_marketing: false }).ilike('email', pattern).eq('consent_marketing', true),
    db.from('leads').update({ consent_marketing: false }).ilike('email', pattern).eq('consent_marketing', true),
  ]);
  for (const { error } of results) if (error && !missing(error)) console.error('Consent switch-off failed', error.code);
}

export type UnsubscribeResult = { ok: true; email: string; stored: boolean } | { ok: false };

/**
 * The unsubscribe link, checked and carried out. The address is read from the
 * record the link names and the token is recomputed with it, so a link can
 * only ever unsubscribe the address it was made for.
 */
export async function unsubscribe(refRaw: string, token: string): Promise<UnsubscribeResult> {
  const ref = parseRef(refRaw);
  const db = serviceDb();
  if (!ref || !db) return { ok: false };
  const { data } = await db
    .from(ref.kind === 'o' ? 'orders' : 'leads')
    .select('email')
    .eq('id', ref.id)
    .maybeSingle();
  const email = typeof data?.email === 'string' ? data.email : '';
  if (!email || !unsubscribeTokenValid(unsubscribeSecret(), ref, email, token)) return { ok: false };
  const stored = await suppress(email, 'unsubscribed', ref.kind === 'o' ? 'link:order' : 'link:lead');
  return { ok: true, email: normalEmail(email), stored };
}

/** Shown on the page: "j***@gmail.com", enough to recognise, not enough to harvest. */
export const maskEmail = (email: string) => email.replace(/^(.)[^@]*(@.*)$/, '$1***$2');

const ORDER_COLS = 'id, order_number, status, email, name, items, created_at, paid_at, shipped_at, delivered_at, return_requested_at, refunded_at';

export async function loadSnapshot(now = new Date()): Promise<Snapshot> {
  const db = serviceDb();
  if (!db) throw new Error('database not configured');
  const since = (days: number) => new Date(now.getTime() - days * 86400000).toISOString();

  // The two tables the safety rules rest on. Without them: throw, send nothing.
  const [sup, sends] = await Promise.all([
    db.from('marketing_suppressions').select('email, reason, created_at'),
    db.from('marketing_sends').select('flow, ref, email, sent_at').gte('sent_at', since(400)),
  ]);
  if (sup.error || sends.error) throw new Error(`marketing tables unavailable (${sup.error?.code ?? sends.error?.code}); run supabase/0081_marketing_consent.sql`);

  // Before the consent columns exist the orders are still read, without them: then nobody qualifies.
  const readOrders = (cols: string) => db.from('orders').select(cols).gte('created_at', since(400)).returns<OrderRow[]>();
  let orders = await readOrders(`${ORDER_COLS}, consent_marketing, consent_at`);
  if (missing(orders.error)) orders = await readOrders(ORDER_COLS);
  if (orders.error) throw new Error(`orders unreadable (${orders.error.code})`);

  const leads = await db
    .from('leads')
    .select('id, created_at, name, email, brand, model, status, source, quoted_price, retracted_at, consent_marketing, consent_at')
    .gte('created_at', since(30))
    .not('email', 'is', null);
  if (leads.error) console.error('Leads unreadable, lead follow-up skipped', leads.error.code);

  const orderRows = (orders.data ?? []) as OrderRow[];
  const reviews = orderRows.length
    ? await db.from('product_reviews').select('order_id').in('order_id', orderRows.map((o) => o.id))
    : { data: [], error: null };

  return {
    now,
    orders: orderRows,
    leads: (leads.error ? [] : leads.data ?? []) as LeadRow[],
    reviewedOrderIds: [...new Set((reviews.data ?? []).map((r: { order_id: string }) => r.order_id))],
    suppressions: (sup.data ?? []) as Snapshot['suppressions'],
    sends: (sends.data ?? []) as Snapshot['sends'],
  };
}

export async function claimSend(row: { flow: FlowId; ref: string; email: string; sent_at: string }): Promise<boolean> {
  const db = serviceDb();
  if (!db) return false;
  const { error } = await db.from('marketing_sends').insert([{ ...row, status: 'sent' }]);
  if (error && error.code !== '23505') console.error('Send not claimed', row.flow, error.code);
  return !error;
}

export async function markSendFailed(flow: FlowId, ref: string): Promise<void> {
  const db = serviceDb();
  if (!db) return;
  await db.from('marketing_sends').update({ status: 'failed' }).eq('flow', flow).eq('ref', ref);
}

export async function markSendProvider(flow: FlowId, ref: string, providerId: string): Promise<void> {
  const db = serviceDb();
  if (!db) return;
  const { error } = await db.from('marketing_sends').update({ provider_id: providerId }).eq('flow', flow).eq('ref', ref);
  if (error && !missing(error)) console.error('Provider id not stored', flow, error.code);
}

export interface MarketingEvent { svixId: string | null; providerId: string | null; type: string; email: string | null; url: string | null; occurredAt: string }

/** One delivery event from Resend. A retried webhook (same svix id) is one row. Returns false only on a real write error. */
export async function recordEvent(e: MarketingEvent): Promise<boolean> {
  const db = serviceDb();
  if (!db) return false;
  const { error } = await db.from('marketing_events').upsert(
    [{ svix_id: e.svixId, provider_id: e.providerId, type: e.type, email: e.email ? normalEmail(e.email) : null, url: e.url, occurred_at: e.occurredAt }],
    { onConflict: 'svix_id', ignoreDuplicates: true }
  );
  if (error) console.error(missing(error) ? 'Event not stored: run supabase/0084_marketing_events.sql' : 'Event not stored', error.code);
  return !error;
}
