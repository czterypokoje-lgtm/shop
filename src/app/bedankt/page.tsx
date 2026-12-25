import React from 'react';
import { mollieKey } from '@/lib/mollieKey';
import Link from 'next/link';
import type { Metadata } from 'next';
import { createClient } from '@supabase/supabase-js';
import { finalizeOrder } from '@/lib/orderFinalize';
import { getShopProductBySlug } from '@/lib/shopCatalog';
import { SITE_CONFIG, WHATSAPP_URL } from '@/config/site.config';
import { formatPrice } from '@/lib/catalog';
import { SERVICE_NEEDS, shipWait, type ServiceOption } from '@/lib/services';
import PaidEffects from './PaidEffects';
import TrackView from '@/components/webshop/TrackView';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: { absolute: 'Bedankt voor uw bestelling | Autosleutel24' },
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

type Line = { slug?: string; sku?: string; service?: ServiceOption; title: string; quantity: number; unitPrice?: number; discount?: number; coupon?: number; lineTotal: number };

const CONFIRM = 'U ontvangt een bevestiging per e-mail.';
const SHIP = 'Wij verzenden uw bestelling binnen 2–3 werkdagen.';
const SHIP_AFTER = 'Wij verzenden uw bestelling nadat wij de service hebben uitgevoerd.';

/** What happens next, for the one service every line of the order used; generic when the lines differ or the service is unknown. */
function nextSteps(items: Line[]): string[] {
  const services = new Set(items.map((l) => l.service));
  const service = services.size === 1 ? [...services][0] : undefined;
  if (service === 'mobile_tech') {
    return [CONFIRM, 'Wij bellen u om een afspraak te maken.', 'Onze monteur komt naar uw auto, freest de sleutel en leert hem in.'];
  }
  if (service && SERVICE_NEEDS[service]?.oldKey) {
    return [
      'U ontvangt per e-mail het verzendadres en een korte instructie.',
      'U stuurt uw oude sleutel op, met uw bestelnummer en een kopie van uw kentekenbewijs. De verzendkosten betaalt u zelf.',
      `Wij ${service.startsWith('repair') ? 'repareren uw sleutel, ' : ''}zetten de elektronica over${SERVICE_NEEDS[service].cut ? ', frezen de baard' : ''} en sturen alles binnen twee werkdagen na ontvangst terug.`,
    ];
  }
  if (service === 'cut_only') return [CONFIRM, 'Wij frezen de baard op de sleutelcode die u heeft doorgegeven. Uw kenteken gebruiken wij alleen om het sleutelprofiel te controleren.', SHIP_AFTER];
  if (service && SERVICE_NEEDS[service]) return [CONFIRM, SHIP, 'U heeft 14 dagen bedenktijd zolang de sleutel ongebruikt is.'];
  return [CONFIRM, shipWait(items.map((l) => l.service)) ? SHIP_AFTER : SHIP, 'Vragen over uw bestelling? Vermeld uw bestelnummer.'];
}

/**
 * Mollie redirects here for every outcome. The status shown is read back from
 * Mollie itself, for display only — the order row is moved by the webhook.
 * The order number is all this page asks for, and people share it (WhatsApp, a
 * parcel label). So nothing personal is shown and there is no signed link to the
 * order page with the address and the invoice: that link is in the e-mail.
 */
async function lookup(orderNumber: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.storage_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.storage_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !/^AS24-\d{2}-[A-Z0-9]{6}$/.test(orderNumber)) return null;
  const supabase = createClient(url, key);
  const { data } = await supabase
    .from('orders')
    .select('id, order_number, status, total_inc, items, mollie_payment_id')
    .eq('order_number', orderNumber)
    .maybeSingle();
  if (!data) return null;

  let status: string = data.status;
  if (status === 'pending' && data.mollie_payment_id && mollieKey()) {
    try {
      const res = await fetch(`https://api.mollie.com/v2/payments/${data.mollie_payment_id}`, {
        headers: { Authorization: `Bearer ${mollieKey()}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      // Same check as the webhook: only "paid" when it is this amount.
      const p = res.ok ? await res.json() : null;
      if (p && (p.status !== 'paid' || p.amount?.value === Number(data.total_inc).toFixed(2))) status = p.status;

      /*
       * Mollie says paid and the amount agrees, so finish the order here.
       *
       * This page is the backstop for a webhook that never arrived. It used to
       * be display-only, which left the webhook as the single thing in the
       * system able to finalise an order — no cron, no reconciliation — so a
       * lost POST meant the customer stood here reading "uw betaling is
       * ontvangen" while the office never learned the order existed. The
       * evidence to prevent that was already on this page; it just went unused.
       *
       * Nothing here trusts the URL: the write only happens on a status this
       * server fetched from Mollie with its own key, for an amount matching our
       * own row, through the same idempotent transition the webhook uses. Safe
       * on every refresh — whichever of the two gets there first does the work
       * and the other is told the row had already moved, so the customer cannot
       * be e-mailed twice nor the stock decremented twice.
       *
       * Never allowed to break the page. Somebody who has just paid must see
       * their confirmation even if the mail provider is down or the stock RPC
       * has not been granted yet: the status above is already right for display,
       * and a failed write is the office's problem, not the customer's.
       */
      if (status === 'paid') {
        try {
          await finalizeOrder(supabase, { orderId: data.id, paymentId: data.mollie_payment_id, next: 'paid', imageOf: async (slug) => (await getShopProductBySlug(slug, true))?.image ?? null });
        } catch (err) {
          console.error('Thank-you page could not finalise order', data.order_number, err);
        }
      }
    } catch {}
  }
  return { ...data, status, items: (Array.isArray(data.items) ? data.items : []) as Line[] };
}

export default async function ThankYouPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const number = (Array.isArray(sp.order) ? sp.order[0] : sp.order) ?? '';
  const order = await lookup(number);
  // Only its shape is checked here; api/meta/purchase decides whether it is the real one.
  const mt = (Array.isArray(sp.mt) ? sp.mt[0] : sp.mt) ?? '';
  const metaToken = /^[A-Za-z0-9_-]{32}$/.test(mt) ? mt : undefined;
  const paid = order && ['paid', 'processing', 'shipped', 'delivered'].includes(order.status);
  const failed = order && ['canceled', 'cancelled', 'expired', 'failed'].includes(order.status);

  return (
    <div className={styles.page}>
      {failed && <TrackView event="payment_failed" tag={['step', 'payment_failed']} params={{ status: order.status, value: Number(order.total_inc) }} />}
      {paid ? (
        <>
          <h1 className={styles.title}>Bedankt, uw betaling is ontvangen</h1>
          <p className={styles.number}>{order.order_number}</p>
          <p className={styles.text}>
            U ontvangt een bevestiging per e-mail.
          </p>
          <ul className={styles.lines}>
            {order.items.map((l, i) => (
              <li key={i}><span>{l.quantity}× {l.title}{l.coupon ? ` (kortingscode −${formatPrice(l.coupon)})` : ''}</span><span>{formatPrice(l.lineTotal)}</span></li>
            ))}
            <li className={styles.total}><span>Totaal incl. btw</span><span>{formatPrice(Number(order.total_inc))}</span></li>
          </ul>
          <h2 className={styles.stepsTitle}>Wat gebeurt er nu?</h2>
          <ol className={styles.steps}>
            {nextSteps(order.items).map((t) => <li key={t}>{t}</li>)}
          </ol>
          <p className={styles.text}>
            De link naar uw bestelling en factuur staat in de bevestigingsmail. Niet ontvangen? <Link href="/bestelling-volgen">Volg uw bestelling</Link> met uw bestelnummer en postcode.{' '}
            Vragen? <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">Stuur een WhatsApp</a>.
          </p>
          <PaidEffects
            orderNumber={order.order_number}
            value={Number(order.total_inc)}
            metaToken={metaToken}
            // 5 working days; longer when the old key has to reach us first or a technician comes by.
            deliveryDays={order.items.some((l) => l.service === 'mobile_tech' || (l.service && SERVICE_NEEDS[l.service]?.oldKey)) ? 21 : 7}
            items={order.items.map((l) => ({
              item_id: l.slug ?? l.sku ?? l.title,
              item_name: l.title,
              price: l.unitPrice != null ? l.unitPrice - ((l.discount ?? 0) + (l.coupon ?? 0)) / l.quantity : l.lineTotal / l.quantity,
              quantity: l.quantity,
            }))}
          />
        </>
      ) : failed ? (
        <>
          <h1 className={styles.title}>De betaling is niet gelukt</h1>
          <p className={styles.text}>
            Er is niets afgeschreven. Uw winkelmand staat nog klaar — probeer het opnieuw of kies een
            andere betaalmethode.
          </p>
          <Link href="/winkelmand" className={styles.cta}>Terug naar winkelmand</Link>
        </>
      ) : (
        <>
          <h1 className={styles.title}>Bedankt voor uw bestelling</h1>
          {order && <p className={styles.number}>{order.order_number}</p>}
          <p className={styles.text}>
            Wij wachten nog op de bevestiging van uw bank. Zodra die binnen is, ontvangt u een e-mail.
            Duurt dat langer dan een uur? Bel <a href={`tel:${SITE_CONFIG.phoneTel}`}>{SITE_CONFIG.phone}</a> of{' '}
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">stuur een WhatsApp</a>.
          </p>
        </>
      )}

      <Link href="/catalogus" className={styles.more}>Verder winkelen</Link>
    </div>
  );
}
