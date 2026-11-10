import { NextResponse } from 'next/server';
import { mollieKey as getMollieKey } from '@/lib/mollieKey';
import { createClient } from '@supabase/supabase-js';
import { sendMail, orderConfirmation, orderNotification } from '@/lib/email';
import { notifySlackOrder } from '@/lib/slack';
import { reportPurchase } from '@/lib/ga4';
import { inCoreArea } from '@/lib/serviceArea';
import { SERVICE_LABEL, SERVICE_NEEDS, type ServiceOption } from '@/lib/services';

interface OrderLine {
  title: string;
  quantity: number;
  lineTotal: number;
  service?: ServiceOption;
  slug?: string;
  unitPrice?: number;
}

/**
 * Mollie payment webhook.
 *
 * Mollie posts only a payment id — never an amount or a status — so the status
 * has to be fetched back from the API. That is deliberate on their side: it
 * means a forged POST cannot mark an order paid, because we always ask Mollie
 * what actually happened.
 *
 * Must be idempotent: Mollie retries until it gets a 200, so the same id can
 * arrive several times. Orders are only ever moved forward, never back.
 */

export const dynamic = 'force-dynamic';

const STATUS_MAP: Record<string, string> = {
  paid: 'paid',
  canceled: 'cancelled',
  expired: 'cancelled',
  failed: 'cancelled',
};

export async function POST(request: Request) {
  const mollieKey = getMollieKey();
  if (!mollieKey) {
    console.error('Webhook received but MOLLIE_API_KEY is not configured');
    return new NextResponse(null, { status: 500 });
  }

  let paymentId: string | null = null;
  try {
    const form = await request.formData();
    const id = form.get('id');
    if (typeof id === 'string') paymentId = id;
  } catch {
    // Mollie sends form-encoded; anything else is not a webhook we recognise.
  }

  if (!paymentId || !/^tr_[A-Za-z0-9]+$/.test(paymentId)) {
    return new NextResponse(null, { status: 400 });
  }

  try {
    const res = await fetch(`https://api.mollie.com/v2/payments/${paymentId}`, {
      headers: { Authorization: `Bearer ${mollieKey}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      console.error('Could not read payment back from Mollie', paymentId);
      // 500 so Mollie retries rather than giving up on a transient failure.
      return new NextResponse(null, { status: 500 });
    }

    const payment = await res.json();
    const next = STATUS_MAP[payment.status];
    if (!next) return new NextResponse(null, { status: 200 }); // open/pending

    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.storage_SUPABASE_URL;
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.storage_SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseKey) return new NextResponse(null, { status: 500 });

    const supabase = createClient(supabaseUrl, supabaseKey);

    // By payment id, or by our own order id if storing the payment id failed at checkout.
    const orderId = /^[0-9a-f-]{36}$/i.test(String(payment.metadata?.orderId)) ? String(payment.metadata.orderId) : null;
    const { data: current } = await supabase
      .from('orders')
      .select('id, status, total_inc')
      .or(orderId ? `mollie_payment_id.eq.${paymentId},id.eq.${orderId}` : `mollie_payment_id.eq.${paymentId}`)
      .limit(1)
      .maybeSingle();
    if (!current) return new NextResponse(null, { status: 200 }); // not ours

    /*
     * Refunds and chargebacks arrive on the same webhook while the payment
     * itself stays "paid". Fully refunded or charged back → refunded; the
     * office handles partial refunds by hand.
     */
    const refunded = Number(payment.amountRefunded?.value ?? 0);
    const chargedBack = Number(payment.amountChargedBack?.value ?? 0);
    if (current.status !== 'pending' && refunded + chargedBack >= Number(current.total_inc)) {
      await supabase.from('orders').update({ status: 'refunded' }).eq('id', current.id).neq('status', 'refunded');
      return new NextResponse(null, { status: 200 });
    }

    /*
     * Paid, but for this order and this amount? The payment is read back from
     * Mollie, so a mismatch means our own order row and payment disagree —
     * leave it pending for the office rather than ship on it.
     */
    if (
      next === 'paid' &&
      (payment.amount?.currency !== 'EUR' ||
        payment.amount?.value !== Number(current.total_inc).toFixed(2) ||
        payment.metadata?.orderId !== current.id)
    ) {
      console.error('Paid amount or order does not match', paymentId, payment.amount, current.total_inc);
      return new NextResponse(null, { status: 200 });
    }

    // Only ever advance a pending order. A late "expired" callback must not
    // undo an order that Mollie already reported as paid.
    const { data: updated, error } = await supabase
      .from('orders')
      .update({ status: next, paid_at: next === 'paid' ? new Date().toISOString() : null, mollie_payment_id: paymentId })
      .eq('id', current.id)
      .eq('status', 'pending')
      .select(
        'order_number, name, email, phone, street, postcode, city, kenteken, internal_note, items, total_inc, shipping_cost, needs_technician'
      );

    if (error) {
      console.error('Order status update failed', error);
      return new NextResponse(null, { status: 500 });
    }

    /*
     * Confirm the order to the customer, and tell the office.
     *
     * Only on the row this call actually moved from pending to paid — Mollie
     * retries until it gets a 200, and the update matching zero rows is how we
     * know a retry has already been handled. Without that check every retry
     * would send another confirmation.
     *
     * The mail is awaited but never fails the webhook: Mollie must not keep
     * retrying a payment that is correctly recorded because an e-mail provider
     * was briefly down.
     */
    const order = next === 'paid' ? updated?.[0] : undefined;
    if (order) {
      const items = Array.isArray(order.items) ? (order.items as OrderLine[]) : [];
      const payload = { ...order, items } as Parameters<typeof orderConfirmation>[0];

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
                : SERVICE_LABEL.send_in,
              location: order.postcode,
              postcode: order.postcode,
              phone: order.phone,
              name: order.name,
              email: order.email,
              source: 'webshop_service',
            },
          ]).then(({ error: leadError }) => { if (leadError) console.error('Lead insert failed', leadError); })
        : undefined;

      await Promise.allSettled([
        sendMail(orderConfirmation(payload)),
        sendMail(orderNotification({ ...payload, phone: order.phone ?? null })),
        notifySlackOrder({ ...payload, phone: order.phone ?? null }),
        lead,
        reportPurchase({
          clientId: payment.metadata?.gaClientId,
          orderNumber: order.order_number,
          value: Number(order.total_inc),
          shipping: Number(order.shipping_cost),
          items: items.map((i) => ({
            item_id: i.slug ?? i.title,
            item_name: i.title,
            price: i.unitPrice ?? i.lineTotal / i.quantity,
            quantity: i.quantity,
          })),
        }),
      ]);
    }

    return new NextResponse(null, { status: 200 });
  } catch (err) {
    console.error('Webhook failed', err);
    return new NextResponse(null, { status: 500 });
  }
}
