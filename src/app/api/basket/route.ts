import { NextResponse } from 'next/server';
import { getShopProducts } from '@/lib/shopCatalog';
import { shippingFor, FREE_SHIPPING_FROM } from '@/lib/money';
import { serviceTotal, SERVICE_OPTIONS, type ServiceOption } from '@/lib/services';

/**
 * What the basket is worth, and how far it is from free shipping.
 *
 * The basket itself deliberately stores an id, a quantity and a service — never
 * a price (see src/lib/cart.ts). That is the right call and this route does not
 * change it: the shipping bar asks the server what the basket costs rather than
 * trusting anything the browser kept, so a basket left open for a week cannot
 * claim yesterday's total and an edited localStorage cannot talk its way over
 * the threshold.
 *
 * Read-only. It prices a basket and tells you the gap; it writes nothing and
 * reserves nothing.
 */

export const dynamic = 'force-dynamic';

interface Line {
  slug: string;
  quantity: number;
  service: ServiceOption;
}

/** At most this many distinct lines priced in one call — a basket, not a catalogue dump. */
const MAX_LINES = 50;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const raw: unknown[] = Array.isArray(body?.lines) ? body.lines.slice(0, MAX_LINES) : [];

  const lines: Line[] = raw.flatMap((l) => {
    const o = l as Partial<Line>;
    if (typeof o?.slug !== 'string') return [];
    const quantity = Math.min(20, Math.max(1, Math.floor(Number(o.quantity) || 1)));
    const service = SERVICE_OPTIONS.includes(o.service as ServiceOption)
      ? (o.service as ServiceOption)
      : ('product_only' as ServiceOption);
    return [{ slug: o.slug, quantity, service }];
  });

  if (!lines.length) {
    return NextResponse.json({ subtotal: 0, shipping: shippingFor(0), remaining: FREE_SHIPPING_FROM, threshold: FREE_SHIPPING_FROM });
  }

  /* The merged catalogue, so a price the office corrected in the CRM is the
     price this bar counts towards the threshold. */
  const products = await getShopProducts('public');
  const byslug = new Map(products.map((p) => [p.slug, p]));

  let subtotal = 0;
  for (const line of lines) {
    const product = byslug.get(line.slug);
    if (!product || product.price == null) continue; // dropped at checkout too
    /* The same sum the checkout route makes: the article times the quantity,
       plus the service surcharge — and serviceTotal() is what knows that a
       monteur visit is charged once however many keys are on the line. */
    subtotal += product.price * line.quantity + serviceTotal(line.service, line.quantity);
  }
  subtotal = Math.round(subtotal * 100) / 100;

  const shipping = shippingFor(subtotal);
  /* Never negative, and rounded the way money is: a basket €0.004 short must
     not render as "nog €0,00 te gaan" beside a shipping charge. */
  const remaining = Math.max(0, Math.round((FREE_SHIPPING_FROM - subtotal) * 100) / 100);

  return NextResponse.json({ subtotal, shipping, remaining, threshold: FREE_SHIPPING_FROM });
}
