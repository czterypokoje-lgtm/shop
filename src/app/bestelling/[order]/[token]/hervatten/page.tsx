import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { orderTokenValid } from '@/lib/reviewToken';
import { reviewsDb } from '@/lib/reviews';
import ResumeCheckout from './ResumeCheckout';

export const metadata: Metadata = { title: { absolute: 'Bestelling afronden | Autosleutel24' }, robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const PAID = ['paid', 'processing', 'shipped', 'delivered', 'refunded'];

/**
 * The link in the unfinished-checkout mail. Puts the order's lines back in the
 * basket (localStorage, see src/lib/cart.ts) and sends the customer to the
 * checkout. Nothing is charged here; a new order is created when they pay.
 */
export default async function ResumePage({ params }: { params: Promise<{ order: string; token: string }> }) {
  const { order: orderId, token } = await params;
  if (!orderTokenValid(orderId, token)) notFound();
  const db = reviewsDb();
  if (!db) notFound();
  const { data: o } = await db.from('orders').select('id, status, items').eq('id', orderId).maybeSingle();
  if (!o) notFound();
  const lines = (Array.isArray(o.items) ? o.items : []) as { slug?: string; quantity?: number; service?: string }[];
  return (
    <ResumeCheckout
      paid={PAID.includes(o.status)}
      statusHref={`/bestelling/${o.id}/${token}`}
      lines={lines.filter((l) => l.slug).map((l) => ({ slug: l.slug!, quantity: l.quantity ?? 1, service: l.service ?? 'product_only' }))}
    />
  );
}
