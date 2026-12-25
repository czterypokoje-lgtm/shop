import { NextResponse } from 'next/server';
import { mollieKey as getMollieKey } from '@/lib/mollieKey';
import { createClient } from '@supabase/supabase-js';
import { SITE_CONFIG } from '@/config/site.config';
import { shippingFor, VAT_RATE } from '@/lib/catalog';
import { COUPON_AMOUNT, couponApplies, couponFrom } from '@/lib/coupon';
import { COUPON_REFUSAL, couponRefusal, personalCodeMark } from '@/lib/couponCode';
import { formatPrice, type ShipCountry } from '@/lib/money';
import { getShopProductBySlug, overridesHealthy } from '@/lib/shopCatalog';
/*
 * From lib/services, not lib/cart: cart.ts is a client module, and a server
 * route importing from one gets client references instead of the values —
 * SERVICE_OPTIONS.includes() threw and every order 500'd.
 */
import {
  secondKeyDiscount,
  onlyLoose,
  LOOSE_REFUSAL,
  serviceTotal,
  SERVICE_LABEL,
  SERVICE_NEEDS,
  SERVICE_OPTIONS,
  servicesFor,
  type ServiceOption,
} from '@/lib/services';
import { inCoreArea } from '@/lib/serviceArea';
import { isB2B } from '@/lib/b2b';
import { tradeApplies, tradePrice } from '@/lib/trade';
import { currentPartner } from '@/lib/tradeAccount';
import { companyNote, parseCompany } from '@/lib/company';
import { rateLimit, rateLimitConfigured, getClientIp, tooManyRequests } from '@/lib/rateLimit';
import { consentColumns } from '@/lib/marketing/consent';
import { recordOrderConsent } from '@/lib/marketing/store';
import { storeOrderSource } from '@/lib/orderSource';
import { metaPurchaseToken } from '@/lib/reviewToken';

/**
 * Creates an order and starts a Mollie payment.
 *
 * This replaces a mock that returned `{ url: '/success' }` without
 * taking any money — a checkout that reports success without a payment is
 * worse than no checkout at all, so this route fails closed: with no
 * MOLLIE_API_KEY configured it returns 503 and creates nothing.
 *
 * Prices are recalculated here from the catalogue. The basket lives in the
 * customer's localStorage and carries only slugs, quantities and a service
 * choice, so nothing the client sends can change what is charged.
 *
 * Required environment:
 *   MOLLIE_API_KEY   live_… or test_…
 * Optional:
 *   NEXT_PUBLIC_SITE_URL   for the redirect/webhook host in preview builds
 */

export const dynamic = 'force-dynamic';

const RATE_LIMIT = 20;
const RATE_WINDOW = 3600;

const MOLLIE_API = 'https://api.mollie.com/v2/payments';

interface IncomingLine {
  slug: unknown;
  quantity: unknown;
  service: unknown;
}

// The list lives in one place; a service added there is accepted here.
const SERVICES = SERVICE_OPTIONS;

const clean = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  // No line breaks: a key code could otherwise add its own "Zakelijk:" line to the order note.
  const t = v.replace(/\p{Cc}+/gu, ' ').trim();
  return t ? t.slice(0, max) : null;
};

/**
 * AS24-26-K7Q2XM — random, so it can neither be guessed nor collide in the way
 * Date.now() % 100000 did. A collision is still retried against the unique
 * constraint below.
 */
function orderNumber(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const code = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `AS24-${String(new Date().getFullYear()).slice(2)}-${code}`;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const POSTCODE_NL = /^[1-9]\d{3}\s?[A-Za-z]{2}$/;
const POSTCODE_BE = /^[1-9]\d{3}$/;


/**
 * A refusal the customer sees. Until this existed only a Mollie or database
 * failure reached the log; a basket the shop would not sell, or a postcode it
 * would not accept, left no trace, so "why did five checkouts fail yesterday"
 * could not be answered. `code` and `detail` carry no customer data: field
 * names and product slugs only.
 */
function refuse(status: number, code: string, error: string, detail?: unknown, extra?: Record<string, unknown>) {
  console.warn('Checkout refused', JSON.stringify({ status, code, detail }));
  return NextResponse.json({ error, code, ...extra }, { status });
}

export async function POST(request: Request) {
  // An unthrottled order endpoint in production is a config error, not a
  // degraded mode. A transient Upstash failure still lets orders through.
  if (!rateLimitConfigured && process.env.NODE_ENV === 'production') {
    console.error('Rate limiting not configured — refusing checkout');
    return NextResponse.json({ error: 'Server configuration error' }, { status: 503 });
  }
  const ip = getClientIp(request);
  const limit = await rateLimit(`checkout:${ip}`, RATE_LIMIT, RATE_WINDOW);
  if (!limit.ok) {
    console.warn('Checkout refused', JSON.stringify({ status: 429, code: 'rate_limited' }));
    return tooManyRequests(RATE_WINDOW);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Ongeldige aanvraag' }, { status: 400 });
  }

  // Honeypot: create nothing.
  if (typeof body.company === 'string' && body.company.trim() !== '') {
    // A password manager can fill the field too, so a person gets a way through: the form empties it and asks for one more click.
    return refuse(400, 'honeypot', 'Klik nog een keer op "Bestellen en betalen" om door te gaan.');
  }

  /* ── recalculate the basket server-side ── */

  // Without the office's overrides the feed would sell unpublished products at
  // prices nobody set. Refuse rather than guess.
  if (!(await overridesHealthy())) {
    return refuse(503, 'overrides_unavailable', `De webshop is even niet bereikbaar. Bel ons op ${SITE_CONFIG.phone}.`);
  }

  const incoming = Array.isArray(body.lines) ? (body.lines as IncomingLine[]) : [];
  if (!incoming.length) {
    return refuse(400, 'empty_basket', 'Winkelmand is leeg');
  }

  const items: {
    slug: string; stockSlug: string; sku: string; supplierCode: string | null; title: string; quantity: number;
    service: ServiceOption; unitPrice: number; surcharge: number; discount: number; lineTotal: number;
    /** €5 welcome code, already taken off lineTotal. */
    coupon?: number;
    couponCode?: string;
    /** The shop price, when unitPrice is the trade price of a garage or locksmith. */
    listPrice?: number;
  }[] = [];
  const trades: (number | null)[] = [];

  // What the customer had in the basket but cannot buy now — said out loud,
  // never silently dropped from an order they are about to pay for.
  const unavailable: string[] = [];
  const unavailableWhy: { slug: string; why: string }[] = [];
  const b2b = await isB2B();
  const partner = await currentPartner();
  // Stock is checked against the basket total per product, not per line.
  const wanted = new Map<string, number>();

  for (const raw of incoming.slice(0, 50)) {
    const slug = clean(raw.slug, 120);
    if (!slug) continue;
    /*
     * Through the merged catalogue: a price the office corrected has to be the
     * price that is charged, and a product taken offline or out of stock must
     * not be sellable through a stale basket someone left open.
     */
    const product = await getShopProductBySlug(slug);
    const unitPrice = product?.price;
    const quantity = Math.min(20, Math.max(1, Math.floor(Number(raw.quantity)) || 1));
    const total = (wanted.get(slug) ?? 0) + quantity;
    wanted.set(slug, total);
    if (
      !product ||
      (product.audience !== 'public' && !b2b) ||
      !product.inStock ||
      unitPrice == null ||
      !Number.isFinite(unitPrice) ||
      unitPrice <= 0 ||
      (product.stockQuantity != null && total > product.stockQuantity)
    ) {
      unavailable.push(product?.titleNl ?? slug);
      unavailableWhy.push({
        slug,
        why: !product ? 'unknown_product'
          : product.audience !== 'public' && !b2b ? 'not_public'
          : !product.inStock ? 'out_of_stock'
          : unitPrice == null || !Number.isFinite(unitPrice) || unitPrice <= 0 ? 'no_price'
          : `over_stock:${total}>${product.stockQuantity}`,
      });
      continue;
    }

    // A paid service this article is not sold with: say so, never quietly deliver the bare article instead.
    if (SERVICES.includes(raw.service as ServiceOption) && !servicesFor(product.category).includes(raw.service as ServiceOption)) {
      return refuse(400, 'service_not_offered', `"${SERVICE_LABEL[raw.service as ServiceOption]}" kan niet bij ${product.titleNl}. Pas uw winkelmand aan.`, { slug, service: raw.service });
    }
    const service =
      SERVICES.includes(raw.service as ServiceOption)
        ? (raw.service as ServiceOption)
        : 'product_only';
    const surcharge = serviceTotal(service, quantity);
    const discount = secondKeyDiscount(product.category, unitPrice, quantity);

    trades.push(partner ? tradePrice(unitPrice, product.costPrice) : null);
    items.push({
      slug,
      // product_overrides, where the counted stock lives, is keyed by the supplier's slug, not by the one in our address.
      stockSlug: product.supplierSlug ?? product.slug,
      sku: product.id,
      // What the office orders at the supplier; stays in the order record, never shown to the customer.
      supplierCode: product.supplierCode ?? null,
      title: product.titleNl,
      quantity,
      service,
      unitPrice,
      surcharge,
      discount,
      lineTotal: Math.round((unitPrice * quantity - discount + surcharge) * 100) / 100,
    });
  }

  if (unavailable.length) {
    return refuse(409, 'unavailable', `Niet (meer) leverbaar: ${unavailable.join(', ')}. Pas uw winkelmand aan.`, unavailableWhy, { unavailable });
  }
  if (!items.length) {
    return refuse(400, 'no_valid_products', 'Geen geldige producten');
  }
  if (onlyLoose(items)) return refuse(400, 'loose_battery_alone', LOOSE_REFUSAL);

  // The trade prices of a garage or locksmith (src/lib/trade.ts), by the same rule the basket was shown with.
  const trade = tradeApplies(items.map((i, n) => ({ price: i.unitPrice, trade: trades[n], quantity: i.quantity })));
  // Logged out or withdrawn since the page was opened: never charge more than was on screen.
  if (trade !== (body.trade === true)) return refuse(409, 'trade_changed', 'De prijzen in uw winkelmand zijn gewijzigd. Ververs de pagina en controleer het totaal.');
  if (trade) items.forEach((i, n) => {
    i.discount = 0;
    if (trades[n] != null) { i.listPrice = i.unitPrice; i.unitPrice = trades[n]; }
    i.lineTotal = Math.round((i.unitPrice * i.quantity + i.surcharge) * 100) / 100;
  });

  const articles = Math.round(items.reduce((s, i) => s + i.lineTotal, 0) * 100) / 100;
  const country: ShipCountry = body.country === 'BE' ? 'BE' : 'NL';

  /* ── customer details ── */

  const email = clean(body.email, 160);
  const name = clean(body.name, 120);
  const phone = clean(body.phone, 40);
  const street = clean(body.street, 160);
  const postcode = clean(body.postcode, 12);
  const city = clean(body.city, 80);

  if (!email || !name || !street || !postcode || !city) {
    const missing = Object.entries({ email, name, street, postcode, city }).filter(([, v]) => !v).map(([k]) => k);
    return refuse(400, 'missing_fields', 'Vul alle verplichte velden in', missing);
  }
  if (!EMAIL.test(email)) {
    return refuse(400, 'bad_email', 'Controleer uw e-mailadres');
  }
  const given = parseCompany(body.business, country);
  if (typeof given === 'string') return refuse(400, 'bad_company', given);
  // A trade order always goes on the company's name.
  const company = given ?? (trade ? partner!.company : null);

  /* ── the discount code, then the totals ── */

  // The browser only sends a code it has shown as applied, so a code that does not hold stops the order: never charge more than was on screen.
  const code = clean(body.coupon, 40);
  if (code) {
    if (trade) return refuse(400, 'coupon_trade', 'Een kortingscode geldt niet boven op de vakhandelprijzen.');
    if (!couponApplies(articles, code)) return refuse(400, 'coupon_minimum', `De kortingscode geldt bij een bestelling vanaf ${formatPrice(couponFrom(code))}.`);
    const why = await couponRefusal(email, code);
    if (why) return refuse(why === 'unavailable' ? 503 : 400, `coupon_${why}`, `${COUPON_REFUSAL[why]} Verwijder de code om zonder korting te bestellen.`);
    // Booked on the line worth most, so the confirmation, the invoice and the order in the CRM all add up without a negative line.
    const on = items.reduce((m, i) => (i.unitPrice * i.quantity > m.unitPrice * m.quantity ? i : m));
    on.coupon = COUPON_AMOUNT;
    Object.assign(on, personalCodeMark(code));
    on.lineTotal = Math.round((on.lineTotal - COUPON_AMOUNT) * 100) / 100;
  }
  const subtotal = Math.round((articles - (code ? COUPON_AMOUNT : 0)) * 100) / 100;
  // On the amount before the code: €5 off must not cost somebody the free shipping.
  const shipping = shippingFor(articles, country);
  const totalInc = Math.round((subtotal + shipping) * 100) / 100;
  const totalExVat = Math.round((totalInc / (1 + VAT_RATE)) * 100) / 100;
  // The country is the customer's choice, never guessed from the postcode: "1011" may be a Dutch one that is not finished.
  if (country === 'BE') {
    if (!POSTCODE_BE.test(postcode)) {
      return refuse(400, 'bad_postcode', 'Controleer uw Belgische postcode (bijv. 2000)');
    }
    if (items.some((i) => i.service === 'mobile_tech')) {
      return refuse(400, 'no_technician_be', 'Onze monteur komt alleen in Nederland. Kies het product zonder monteur.');
    }
  } else if (!POSTCODE_NL.test(postcode)) {
    return refuse(400, 'bad_postcode', 'Controleer uw postcode (bijv. 1234 AB)');
  }

  const needsTechnician = items.some((i) => i.service === 'mobile_tech');
  // Outside the standard provinces the visit is planned by phone first (src/lib/serviceArea.ts).
  const byAppointment = needsTechnician && !inCoreArea(postcode);
  /*
   * Cutting a blade and programming a key both need the vehicle, and both are
   * work we will not do for someone who cannot show the car is theirs. The
   * requirement is read from the service definition rather than hard-coded to
   * the technician option, so a new service cannot slip past it.
   */
  const needsKenteken = items.some((i) => SERVICE_NEEDS[i.service].kenteken);

  const kenteken = clean(body.kenteken, 12);
  if (needsKenteken && !kenteken) {
    return refuse(400, 'kenteken_required', 'Voor frezen, overzetten, repareren of programmeren hebben wij uw kenteken nodig');
  }
  // The confirmation promises a call within one working day.
  if (needsTechnician && !phone) {
    return refuse(400, 'phone_required', 'Voor een monteurbezoek hebben wij uw telefoonnummer nodig');
  }
  const keyCode = clean(body.keyCode, 40);
  // A blade is cut on a code, never on a plate: without one the order cannot be made (owner's rule, src/lib/services.ts).
  if (items.some((i) => SERVICE_NEEDS[i.service].cut) && !keyCode) {
    return refuse(400, 'keycode_required', 'Voor frezen hebben wij uw sleutelcode nodig (security card of dealer). Uit het kenteken kunnen wij de code niet halen.');
  }
  const gaClientId = clean(body.gaClientId, 40);

  /* ── fail closed without a payment provider ── */

  const mollieKey = getMollieKey();
  if (!mollieKey) {
    console.error('MOLLIE_API_KEY is not configured — refusing to create an order');
    return NextResponse.json(
      {
        error:
          'Online betalen is nog niet beschikbaar. Bel ons op ' +
          `${SITE_CONFIG.phone} en wij ronden uw bestelling telefonisch af.`,
      },
      { status: 503 }
    );
  }

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.storage_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.storage_SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return refuse(500, 'no_database', `Bestellen lukt nu even niet. Bel ons op ${SITE_CONFIG.phone}.`);
  }

  const supabase = createClient(supabaseUrl, supabaseKey);
  const base = process.env.NEXT_PUBLIC_SITE_URL || SITE_CONFIG.domain;

  let createdId: string | null = null;
  try {
    let order: { id: string; order_number: string } | null = null;
    let error: { code?: string } | null = null;
    for (let attempt = 0; attempt < 3 && !order; attempt++) {
      ({ data: order, error } = await supabase
      .from('orders')
      .insert([
        {
          order_number: orderNumber(),
          status: 'pending',
          email,
          name,
          phone,
          street,
          postcode: postcode.toUpperCase().replace(/\s+/g, ''),
          city,
          country,
          kenteken,
          items,
          subtotal_inc: subtotal,
          shipping_cost: shipping,
          total_inc: totalInc,
          total_ex_vat: totalExVat,
          total_vat: Math.round((totalInc - totalExVat) * 100) / 100,
          needs_technician: needsTechnician,
          // A key code can cut a key for this car, so it stays in the CRM: never in mail, Slack or the logs.
          internal_note: [
            company && companyNote(company),
            trade && `Vakhandelprijzen: account ${partner!.company.name} (KvK ${partner!.company.kvk})`,
            byAppointment && 'Monteur buiten vast werkgebied: op afspraak. Klant bellen om een datum te plannen.',
            keyCode && `Sleutelcode: ${keyCode}`,
          ].filter(Boolean).join('\n') || null,
        },
      ])
      .select('id, order_number')
      .single());
      if (error?.code !== '23505') break; // only a duplicate order number is retried
    }

    if (error || !order) {
      console.error('Order insert failed:', error);
      return NextResponse.json({ error: 'Bestelling kon niet worden aangemaakt' }, { status: 500 });
    }
    createdId = order.id;

    /*
     * Where the visit came from: the browser's first touch (only sent after
     * consent) plus the ad click id in the main site's as24_clickid cookie.
     * A separate update after the insert, never part of it: storeOrderSource
     * does not throw, and an order must not fail because a column from
     * supabase/0080_order_source.sql has not been added yet.
     */
    await storeOrderSource(supabase, order.id, body.attr, request.headers.get('cookie'));

    const metaToken = metaPurchaseToken(order.id);

    const payment = await fetch(MOLLIE_API, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${mollieKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: { currency: 'EUR', value: totalInc.toFixed(2) },
        description: `Autosleutel24 ${order.order_number}`,
        // No method list: Mollie shows whatever is switched on in the profile. Asking for one that is
        // not active (e.g. creditcard before approval) made Mollie refuse the whole payment.
        locale: 'nl_NL',
        // &mt: proof for api/meta/purchase that this browser is the one that paid (lib/reviewToken.ts). Absent without a signing secret.
        redirectUrl: `${base}/bedankt?order=${order.order_number}${metaToken ? `&mt=${metaToken}` : ''}`,
        // Mollie refuses a webhook it cannot reach; locally the webhook is called by hand.
        ...(/localhost|127\.0\.0\.1/.test(base) ? {} : { webhookUrl: `${base}/api/checkout/webhook` }),
        metadata: {
          orderId: order.id,
          orderNumber: order.order_number,
          ...(gaClientId && /^\d+\.\d+$/.test(gaClientId) ? { gaClientId } : {}),
        },
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!payment.ok) {
      const reason = await payment.text();
      console.error('Mollie rejected the payment', reason);
      await supabase.from('orders').update({ status: 'cancelled' }).eq('id', order.id);
      // Mollie's own title (e.g. "Unauthorized request") helps whoever reads the error; no key or customer data in it.
      const title = (() => { try { const j = JSON.parse(reason); return [j.title, j.detail, j.field && `veld: ${j.field}`].filter(Boolean).join(' — '); } catch { return ''; } })();
      return NextResponse.json({ error: 'Betaling kon niet worden gestart', mollie: title || undefined }, { status: 502 });
    }

    createdId = null; // a payment exists now: never cancel this order from here on
    const json = await payment.json();
    // The webhook also finds the order by metadata.orderId, so a failure here is logged, not fatal.
    const { error: idError } = await supabase
      .from('orders')
      .update({ mollie_payment_id: json.id })
      .eq('id', order.id);
    if (idError) console.error('Could not store Mollie payment id', order.id, idError);

    // Marketing e-mail consent: only a ticked box, as a separate update so the order never fails on it (src/lib/marketing/consent.ts).
    await recordOrderConsent(order.id, consentColumns(body.marketingConsent, ip === 'unknown' ? null : ip));

    return NextResponse.json({
      orderNumber: order.order_number,
      checkoutUrl: json._links?.checkout?.href,
    });
  } catch (err) {
    console.error('Checkout failed:', err);
    // No payment was started (or we never heard back): don't leave a pending order behind.
    if (createdId) await supabase.from('orders').update({ status: 'cancelled' }).eq('id', createdId).eq('status', 'pending').then(undefined, () => {});
    return NextResponse.json({ error: 'Er ging iets mis' }, { status: 500 });
  }
}
