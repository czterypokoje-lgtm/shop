import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { orderTokenValid } from '@/lib/reviewToken';
import { reviewsDb } from '@/lib/reviews';
import { trackingUrl } from '@/lib/email';
import { formatPrice } from '@/lib/money';
import { SERVICE_LABEL, type ServiceOption } from '@/lib/services';
import { SITE_CONFIG, WHATSAPP_URL } from '@/config/site.config';
import { BASE } from '@/lib/base';

export const metadata: Metadata = { title: { absolute: 'Uw bestelling | Autosleutel24' }, robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

type Line = { title: string; quantity: number; lineTotal: number; service?: ServiceOption; coupon?: number };

const when = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Amsterdam' }).format(new Date(iso)) : null;

/** The customer's view of one order: where it is, what was bought, and the paperwork. Opened only from a signed link. */
export default async function OrderStatusPage({ params }: { params: Promise<{ order: string; token: string }> }) {
  const { order: orderId, token } = await params;
  if (!orderTokenValid(orderId, token)) notFound();
  const db = reviewsDb();
  if (!db) notFound();
  const { data: o } = await db
    .from('orders')
    .select('id, order_number, status, name, street, postcode, city, items, total_inc, shipping_cost, needs_technician, carrier, tracking_code, created_at, paid_at, shipped_at, delivered_at, return_requested_at, invoice_id')
    .eq('id', orderId)
    .maybeSingle();
  if (!o) notFound();

  const items = (Array.isArray(o.items) ? o.items : []) as Line[];
  const paid = ['paid', 'processing', 'shipped', 'delivered'].includes(o.status);
  const track = o.tracking_code ? trackingUrl(o.carrier, o.tracking_code, o.postcode) : '';
  const rank = { pending: 0, paid: 1, processing: 2, shipped: 3, delivered: 4 }[o.status as string] ?? -1;
  const steps = [
    ['Bestelling geplaatst', when(o.created_at)],
    ['Betaling ontvangen', when(o.paid_at)],
    [o.needs_technician ? 'Afspraak wordt ingepland' : 'In behandeling', null],
    [o.needs_technician ? 'Monteur op locatie' : 'Verzonden', when(o.shipped_at)],
    [o.needs_technician ? 'Afgerond' : 'Bezorgd', when(o.delivered_at)],
  ] as const;

  const card: React.CSSProperties = { background: '#fff', border: '1px solid #e5e7eb', borderRadius: 'var(--shop-radius)', padding: '1.25rem', marginBottom: '1rem' };

  return (
    <div style={{ maxWidth: 760, margin: '0 auto', padding: '2rem 1.25rem 4rem', color: '#0f172a' }}>
      <h1 style={{ fontSize: '1.7rem', fontWeight: 800, margin: '0 0 .3rem' }}>Bestelling {o.order_number}</h1>
      <p style={{ color: '#475569', margin: '0 0 1.5rem' }}>Geplaatst op {when(o.created_at)} door {o.name}.</p>

      {o.status === 'cancelled' && <p role="status" style={{ ...card, background: '#fef2f2', borderColor: '#fecaca' }}>Deze bestelling is geannuleerd. Er is niets afgeschreven, of het bedrag is teruggestort.</p>}
      {o.status === 'refunded' && <p role="status" style={{ ...card, background: '#eef6ff', borderColor: '#bfdbfe' }}>Deze bestelling is terugbetaald.</p>}
      {o.return_requested_at && <p role="status" style={{ ...card, background: '#fdf6e3', borderColor: '#f0d9a0' }}>Herroeping ontvangen op {when(o.return_requested_at)}. Wij betalen binnen 14 dagen terug zodra het artikel binnen is.</p>}

      {rank >= 0 && (
        <ol style={{ ...card, listStyle: 'none', margin: '0 0 1rem', display: 'grid', gap: '.6rem' }} aria-label="Status">
          {steps.map(([label, at], i) => {
            const done = i <= rank;
            return (
              <li key={label} style={{ display: 'flex', gap: '.75rem', alignItems: 'baseline', color: done ? '#0f172a' : '#94a3b8', fontWeight: i === rank ? 700 : 400 }}>
                <span aria-hidden="true" style={{ width: '1.1rem', height: '1.1rem', borderRadius: '50%', flex: 'none', background: done ? 'var(--shop-buy, #2a7d2e)' : '#e2e8f0', display: 'inline-block', position: 'relative', top: '.2rem' }} />
                <span>{label}{at ? <span style={{ display: 'block', fontSize: '.8rem', fontWeight: 400, color: '#64748b' }}>{at}</span> : null}</span>
              </li>
            );
          })}
        </ol>
      )}

      {o.tracking_code && (
        <div style={card}>
          <strong>Track &amp; trace</strong>
          <p style={{ margin: '.3rem 0 0' }}>
            {o.carrier ?? 'Vervoerder'}: {track ? <a href={track} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--shop-accent)', fontWeight: 700 }}>{o.tracking_code}</a> : o.tracking_code}
          </p>
        </div>
      )}

      <div style={card}>
        <strong>Artikelen</strong>
        <ul style={{ listStyle: 'none', padding: 0, margin: '.5rem 0 0', display: 'grid', gap: '.4rem' }}>
          {items.map((l, i) => (
            <li key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
              <span>{l.quantity}× {l.title}{l.service && l.service !== 'product_only' ? <span style={{ display: 'block', fontSize: '.8rem', color: '#64748b' }}>{SERVICE_LABEL[l.service]}</span> : null}{l.coupon ? <span style={{ display: 'block', fontSize: '.8rem', color: '#64748b' }}>Kortingscode −{formatPrice(l.coupon)}</span> : null}</span>
              <span>{formatPrice(l.lineTotal)}</span>
            </li>
          ))}
          <li style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}><span>Verzending</span><span>{Number(o.shipping_cost) === 0 ? 'Gratis' : formatPrice(Number(o.shipping_cost))}</span></li>
          <li style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, borderTop: '1px solid #e5e7eb', paddingTop: '.4rem' }}><span>Totaal incl. btw</span><span>{formatPrice(Number(o.total_inc))}</span></li>
        </ul>
        <p style={{ margin: '.8rem 0 0', fontSize: '.9rem', color: '#475569' }}>Bezorgadres: {o.street}, {o.postcode} {o.city}</p>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.6rem' }}>
        {/* A plain link, with the base path by hand: next/link would try to open the file as a page. */}
        {paid && <a href={`${BASE}/bestelling/${o.id}/${token}/factuur/pdf`} style={{ background: 'var(--shop-accent)', color: '#fff', padding: '.7rem 1rem', borderRadius: 'var(--shop-radius)', fontWeight: 700, textDecoration: 'none' }}>Factuur downloaden (pdf)</a>}
        {paid && !o.return_requested_at && <Link href={`/herroepen?order=${o.order_number}`} style={{ border: '1.5px solid #e5e7eb', padding: '.7rem 1rem', borderRadius: 'var(--shop-radius)', fontWeight: 700, textDecoration: 'none', color: '#0f172a' }}>Overeenkomst herroepen</Link>}
      </div>
      <p style={{ marginTop: '1.5rem', color: '#475569', fontSize: '.9rem' }}>
        Vragen over deze bestelling? Bel <a href={`tel:${SITE_CONFIG.phoneTel}`}>{SITE_CONFIG.phone}</a>, <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">stuur een WhatsApp</a> of mail <a href={`mailto:${SITE_CONFIG.mail.support}`}>{SITE_CONFIG.mail.support}</a>. Vermeld uw bestelnummer.
      </p>
    </div>
  );
}
