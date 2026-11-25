import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { orderTokenValid } from '@/lib/reviewToken';
import { reviewsDb } from '@/lib/reviews';
import { createInvoice } from '@/lib/invoice';
import { SITE_CONFIG } from '@/config/site.config';

export const metadata: Metadata = { title: { absolute: 'Factuur | Autosleutel24' }, robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const MONEY = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });
const DATE = new Intl.DateTimeFormat('nl-NL', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Amsterdam' });
const PAID = ['paid', 'processing', 'shipped', 'delivered', 'refunded'];

/**
 * The factuur, as a page to print or save as pdf — the same shape as the
 * office's own invoice in the CRM. Orders paid before invoicing existed get
 * theirs made here on first view.
 */
export default async function InvoicePage({ params }: { params: Promise<{ order: string; token: string }> }) {
  const { order: orderId, token } = await params;
  if (!orderTokenValid(orderId, token)) notFound();
  const db = reviewsDb();
  if (!db) notFound();
  const { data: o } = await db
    .from('orders')
    .select('id, order_number, status, name, email, phone, street, postcode, city, items, total_inc, shipping_cost, mollie_payment_id, paid_at, invoice_id')
    .eq('id', orderId)
    .maybeSingle();
  if (!o || !PAID.includes(o.status)) notFound();

  // ponytail: two first views at once could make two invoices for a legacy order; new orders are invoiced at payment.
  const invoiceId = o.invoice_id ?? (await createInvoice(db, { ...o, items: Array.isArray(o.items) ? o.items : [] }))?.id;
  if (!invoiceId) notFound();
  const [{ data: inv }, { data: lines }] = await Promise.all([
    db.from('sales_invoices').select('*').eq('id', invoiceId).maybeSingle(),
    db.from('sales_invoice_lines').select('description, quantity, unit_price, vat_rate').eq('invoice_id', invoiceId).order('line_no'),
  ]);
  if (!inv) notFound();

  const th: React.CSSProperties = { textAlign: 'left', borderBottom: '2px solid #0f172a', padding: '.4rem 0', fontSize: '.85rem' };
  const td: React.CSSProperties = { padding: '.45rem 0', borderBottom: '1px solid #e5e7eb', verticalAlign: 'top' };
  const num: React.CSSProperties = { textAlign: 'right', whiteSpace: 'nowrap' };

  return (
    <div style={{ maxWidth: 760, margin: '0 auto', padding: '2rem 1.25rem 4rem', color: '#0f172a', background: '#fff' }}>
      <style>{`@media print { nav, footer, header, .no-print { display: none !important } body { background: #fff } }`}</style>
      <p className="no-print" style={{ margin: '0 0 1rem' }}>
        <Link href={`/bestelling/${o.id}/${token}`} style={{ color: 'var(--shop-accent)' }}>← Terug naar de bestelling</Link> · Gebruik <b>Afdrukken</b> in uw browser om deze factuur als pdf op te slaan.
      </p>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '2rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 800, margin: '0 0 .3rem' }}>Factuur</h1>
          <p style={{ margin: 0 }}>Factuurnummer: <b>{inv.invoice_number}</b><br />Factuurdatum: {DATE.format(new Date(inv.issue_date))}<br />Bestelnummer: {o.order_number}</p>
        </div>
        <div style={{ fontSize: '.9rem' }}>
          <b>{inv.biller_name}</b><br />{inv.biller_street}<br />{inv.biller_postcode} {inv.biller_city}<br />
          KvK {inv.biller_kvk}{inv.biller_btw ? <><br />Btw-id {inv.biller_btw}</> : null}<br />{inv.biller_email}
        </div>
      </div>
      <p style={{ fontSize: '.9rem', margin: '0 0 1.5rem' }}><b>Factuur aan</b><br />{inv.client_name}<br />{inv.client_street}<br />{inv.client_postcode} {inv.client_city}</p>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '1rem' }}>
        <thead><tr><th style={th}>Omschrijving</th><th style={{ ...th, ...num }}>Aantal</th><th style={{ ...th, ...num }}>Prijs excl. btw</th><th style={{ ...th, ...num }}>Btw</th><th style={{ ...th, ...num }}>Bedrag excl. btw</th></tr></thead>
        <tbody>
          {(lines ?? []).map((l, i) => (
            <tr key={i}><td style={td}>{l.description}</td><td style={{ ...td, ...num }}>{Number(l.quantity)}</td><td style={{ ...td, ...num }}>{MONEY.format(Number(l.unit_price))}</td><td style={{ ...td, ...num }}>{Number(l.vat_rate)}%</td><td style={{ ...td, ...num }}>{MONEY.format(Number(l.quantity) * Number(l.unit_price))}</td></tr>
          ))}
        </tbody>
      </table>
      <table style={{ marginLeft: 'auto', borderCollapse: 'collapse', minWidth: 280 }}>
        <tbody>
          <tr><td style={{ padding: '.25rem 1rem .25rem 0' }}>Subtotaal excl. btw</td><td style={num}>{MONEY.format(Number(inv.subtotal))}</td></tr>
          <tr><td style={{ padding: '.25rem 1rem .25rem 0' }}>Btw 21%</td><td style={num}>{MONEY.format(Number(inv.vat_total))}</td></tr>
          <tr><td style={{ padding: '.4rem 1rem .25rem 0', fontWeight: 800, borderTop: '2px solid #0f172a' }}>Totaal incl. btw</td><td style={{ ...num, fontWeight: 800, borderTop: '2px solid #0f172a' }}>{MONEY.format(Number(inv.total))}</td></tr>
        </tbody>
      </table>
      <p style={{ marginTop: '1.5rem', fontSize: '.9rem' }}><b>Voldaan</b>{inv.paid_at ? ` op ${DATE.format(new Date(inv.paid_at))}` : ''} via {SITE_CONFIG.name} webshop (Mollie). Er hoeft niets meer betaald te worden.</p>
      <p style={{ fontSize: '.8rem', color: '#64748b' }}>{inv.notes}</p>
    </div>
  );
}
