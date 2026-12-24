import { readFile } from 'fs/promises';
import path from 'path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { sendMail, orderConfirmation, orderNotification } from '@/lib/email';
import { notifySlackOrder } from '@/lib/slack';
import { readOrderSource } from '@/lib/orderSource';
import { reportPurchase } from '@/lib/ga4';
import { inCoreArea } from '@/lib/serviceArea';
import { SERVICE_LABEL, SERVICE_NEEDS, type ServiceOption } from '@/lib/services';
import { createInvoice } from '@/lib/invoice';
import { invoiceFile } from '@/lib/invoiceFile';
import { orderUrl } from '@/lib/reviewToken';
import { SITE_CONFIG } from '@/config/site.config';

export interface OrderLine {
  slug?: string;
  /** Key of the stock row; orders from before 16 Dec 2026 do not have it. */
  stockSlug?: string;
  sku?: string;
  title: string;
  quantity: number;
  lineTotal: number;
  service?: ServiceOption;
  unitPrice?: number;
  discount?: number;
  coupon?: number;
  image?: string | null;
}

/**
 * Move one order forward, exactly once, and do everything that depends on it.
 *
 * This used to live inline in the Mollie webhook, which made the webhook the
 * only thing in the system able to finalise a paid order: no cron, no
 * reconciliation, no second chance. If that single POST was lost — Mollie
 * exhausting its retries, the parent rewrite not forwarding it, an outage
 * spanning the window — the customer was charged and told it worked, and the
 * office never heard about the order at all.
 *
 * So it lives here instead, and /bedankt calls it too. That page already reads
 * the real status back from Mollie to decide what to tell the customer, so it
 * already holds the evidence needed to move the row; it just used to throw it
 * away. The customer returning from their bank is now the backstop for the
 * webhook, and it is the one moment we know for certain somebody is watching.
 *
 * Everything here hangs off ONE conditional update (`.eq('status','pending')`).
 * Postgres picks the winner, so concurrent callers — a webhook retry and a page
 * refresh arriving together — cannot both pass. The caller that matched zero
 * rows gets `moved: false` and does nothing further. That is what stops a
 * customer being e-mailed twice, and it is why the mail and the stock write sit
 * after the update rather than beside it.
 */
export async function finalizeOrder(
  supabase: SupabaseClient,
  { orderId, paymentId, next, gaClientId, imageOf }: { orderId: string; paymentId?: string | null; next: string; gaClientId?: unknown; /** Product photo for the HTML mail, by slug; optional, never stored. */ imageOf?: (slug: string) => Promise<string | null> }
): Promise<{ moved: boolean }> {
  const { data: updated, error } = await supabase
    .from('orders')
    .update({
      status: next,
      paid_at: next === 'paid' ? new Date().toISOString() : null,
      ...(paymentId ? { mollie_payment_id: paymentId } : {}),
    })
    .eq('id', orderId)
    .eq('status', 'pending')
    .select(
      'id, order_number, name, email, phone, street, postcode, city, kenteken, internal_note, items, total_inc, shipping_cost, needs_technician, mollie_payment_id, paid_at'
    );

  // Thrown, not swallowed: the caller decides whether to ask Mollie to retry.
  if (error) {
    console.error('Order status update failed', orderId, error);
    throw error;
  }

  const order = next === 'paid' ? updated?.[0] : undefined;
  if (!order) return { moved: false };

  const items = Array.isArray(order.items) ? (order.items as OrderLine[]) : [];
  if (imageOf) await Promise.all(items.map(async (l) => { if (l.slug) l.image = await imageOf(l.slug).catch(() => null); }));

  /*
   * The factuur, before the mail, so the confirmation can name its number and
   * link to it. Best effort like everything below: a failed insert is logged
   * and the office makes one by hand; the customer still gets confirmed.
   */
  const invoice = await createInvoice(supabase, { ...order, items }).catch((err) => { console.error('Invoice failed', order.order_number, err); return null; });
  const statusUrl = orderUrl(orderId, SITE_CONFIG.domain);
  const payload = {
    ...order, items, statusUrl,
    invoiceNumber: invoice?.invoice_number ?? null,
    invoiceUrl: statusUrl ? `${statusUrl}/factuur/pdf` : null,
  } as Parameters<typeof orderConfirmation>[0];

  /*
   * Stock first, then the notifications.
   *
   * Nothing in the shop ever reduced stock_quantity. Checkout refused a line
   * when the quantity was already too low (api/checkout/route.ts), but no code
   * path anywhere wrote the column back. With track_stock on and one unit left,
   * every buyer passed that check and every buyer was charged — not a race, a
   * standing condition.
   *
   * Deliberately not fatal. An order that is paid for is paid for; a stock
   * number that failed to move is an inventory problem for the office, not a
   * reason to make Mollie retry a payment we have correctly recorded. Same
   * reasoning the mail below already followed.
   *
   * Lines without a slug (a hand-added service, a legacy order) are skipped
   * rather than guessed at: product_overrides is keyed by slug and nothing else
   * identifies the row.
   */
  await Promise.allSettled(
    items
      .filter((l) => l.slug && l.quantity > 0)
      .map((l) =>
        supabase
          .rpc('decrement_product_stock', { p_slug: l.stockSlug ?? l.slug, p_qty: l.quantity })
          .then(({ error: rpcError }) => {
            if (rpcError) console.error('Stock decrement failed', l.slug, l.quantity, rpcError);
          })
      )
  );

  /*
   * A technician visit or a posted key is also a job for the service side,
   * so it goes into the leads table the rest of the site writes to. Here and
   * not at checkout: an abandoned payment is not a job.
   */
  const needsOldKey = items.some((i) => i.service && SERVICE_NEEDS[i.service].oldKey);
  const lead = order.needs_technician || needsOldKey
    ? supabase.from('leads').insert([
        {
          brand: 'Webshop',
          model: items.map((i) => i.title).join(', ').slice(0, 80),
          // Which of the two brought this lead in — a call-out or a parcel.
          service: order.needs_technician
            ? `${SERVICE_LABEL.mobile_tech}${inCoreArea(order.postcode) ? '' : ' (op afspraak, buiten werkgebied)'}`
            : [...new Set(items.filter((i) => i.service && SERVICE_NEEDS[i.service].oldKey).map((i) => SERVICE_LABEL[i.service!]))].join(', '),
          location: order.postcode,
          postcode: order.postcode,
          phone: order.phone,
          name: order.name,
          email: order.email,
          source: 'webshop_service',
        },
      ]).then(({ error: leadError }) => { if (leadError) console.error('Lead insert failed', leadError); })
    : undefined;

  /*
   * Where the order came from, for the office only (never the customer's mail).
   * Read separately and best effort: it needs the columns of supabase/0080, and
   * an order that is paid must be finalised whether or not they exist yet.
   */
  const source = await readOrderSource(supabase, orderId);

  // The pdf goes along with the confirmation; without it the mail still has the download link.
  const file = invoice ? await invoiceFile(supabase, orderId).catch((err) => { console.error('Invoice pdf failed', order.order_number, err); return null; }) : null;

  // The EU notice on the legal guarantee belongs in the confirmation as well (durable medium); the mail also links to it.
  const notice = await readFile(path.join(process.cwd(), 'public/wettelijke-garantie/eu-kennisgeving-nl.pdf'))
    .catch((err) => { console.error('Guarantee notice not attached', order.order_number, err); return null; });

  await Promise.allSettled([
    sendMail({
      ...orderConfirmation(payload),
      attachments: [
        ...(file ? [{ filename: file.filename, content: file.pdf }] : []),
        ...(notice ? [{ filename: 'wettelijke-garantie.pdf', content: notice }] : []),
      ],
    }),
    sendMail(orderNotification({ ...payload, phone: order.phone ?? null, source })),
    notifySlackOrder({ ...payload, phone: order.phone ?? null, source }),
    lead,
    // Server-side sale for GA4. Only the webhook knows the visitor's client id; without one nothing is sent.
    reportPurchase({
      clientId: gaClientId,
      orderNumber: order.order_number,
      value: Number(order.total_inc),
      shipping: Number(order.shipping_cost),
      items: items.map((i) => ({
        item_id: i.slug ?? i.title,
        item_name: i.title,
        price: i.unitPrice != null ? i.unitPrice - ((i.discount ?? 0) + (i.coupon ?? 0)) / i.quantity : i.lineTotal / i.quantity,
        quantity: i.quantity,
      })),
    }),
  ]);

  return { moved: true };
}
