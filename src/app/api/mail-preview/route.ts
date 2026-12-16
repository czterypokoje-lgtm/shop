import { NextResponse } from 'next/server';
import { orderConfirmation, orderShipped, withdrawalReceived } from '@/lib/email';
import { MAILS } from '@/lib/marketing/flows';
import { getProductBySlug } from '@/lib/catalog';
import { SITE_CONFIG } from '@/config/site.config';

export const dynamic = 'force-dynamic';

/**
 * Development only: renders each mail with sample data so the HTML can be
 * looked at in a browser. /api/mail-preview?mail=confirmation|shipped|
 * withdrawal|abandoned|program_help|review|spare_key|battery|lead. 404 in production.
 */
export async function GET(request: Request) {
  if (process.env.NODE_ENV === 'production') return new NextResponse(null, { status: 404 });
  const which = new URL(request.url).searchParams.get('mail') ?? 'confirmation';
  const p = getProductBySlug('afstandsbediening-voor-fiat-ducato-3-knoppen-orr130fi', true);
  const items = [{ slug: p?.slug ?? 'x', title: p?.titleNl ?? 'Klapsleutel met afstandsbediening', quantity: 1, lineTotal: 127.94, unitPrice: 107.99, surcharge: 19.95, service: 'cut_only' as const, image: p?.image ?? null }];
  const order = { id: 'f0000000-0000-4000-8000-000000000001', order_number: 'AS24-26-K7Q2XM', status: 'pending', name: 'Anna de Vries', email: 'anna@example.com', street: 'Kapelstraat 9c', postcode: '1404 HT', city: 'Bussum', items, total_inc: 127.94, shipping_cost: 0, needs_technician: false, created_at: new Date().toISOString(), consent_marketing: true };
  const base = 'http://localhost:3142';
  const unsub = `${base}/afmelden/o-${order.id}/token`;
  const mail =
    which === 'shipped' ? orderShipped({ ...order, carrier: 'PostNL', tracking_code: '3SABCD1234567', reviewUrl: `${base}/review/x/t`, statusUrl: `${base}/bestelling/x/t`, invoiceUrl: `${base}/bestelling/x/t/factuur/pdf` })
    : which === 'withdrawal' ? withdrawalReceived({ orderNumber: order.order_number, name: order.name, email: order.email, items: '1× Klapsleutel Fiat Ducato', reason: null, receivedAt: new Date(), matched: true })
    : which === 'abandoned' ? MAILS.abandoned_checkout(order, `${base}/bestelling/x/t/hervatten`, unsub)
    : which === 'program_help' ? MAILS.program_help({ ...order, status: 'delivered' }, 'key', items[0].title, `${base}/advies/autosleutel-inleren-programmeren`, unsub)
    : which === 'review' ? MAILS.review_request({ ...order, status: 'delivered' }, `${base}/review/x/t`, unsub)
    : which === 'spare_key' ? MAILS.spare_key({ ...order, status: 'delivered' }, items[0].title, unsub)
    : which === 'battery' ? MAILS.battery({ ...order, status: 'delivered' }, 'Sleutelbehuizing Peugeot', unsub)
    : which === 'lead' ? MAILS.lead_followup({ id: 'l1', created_at: new Date().toISOString(), name: 'Pieter Willems', email: 'p@example.com', brand: 'Volkswagen', model: 'Golf' }, unsub)
    : orderConfirmation({ ...order, statusUrl: `${base}/bestelling/x/t`, invoiceNumber: 'I-00042', invoiceUrl: `${base}/bestelling/x/t/factuur/pdf` });
  // Locally SITE_CONFIG.domain is whatever .env says; point assets at this server so the preview shows the real pictures.
  const html = (mail.html ?? `<pre>${mail.text}</pre>`).split(SITE_CONFIG.domain).join(new URL(request.url).origin);
  return new NextResponse(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
}
