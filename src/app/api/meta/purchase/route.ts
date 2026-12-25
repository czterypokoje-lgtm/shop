import { NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SITE_CONFIG } from '@/config/site.config';
import { rateLimit, getClientIp, tooManyRequests } from '@/lib/rateLimit';
import { metaPurchaseTokenValid } from '@/lib/reviewToken';
import { cleanFbc, fbcFromClickId, marketingConsent, readCookie, sendPurchase } from '@/lib/metaCapi';

/**
 * Reports one paid order to Meta from the server (Conversions API).
 *
 * Called by /bedankt in the browser that paid (lib/track.ts, reportMetaPurchase).
 * It goes to our own address, so an ad blocker that stops Meta's pixel does not
 * stop this; lib/metaCapi.ts explains what is sent and why it is counted once.
 *
 * Four things must all be true before anything leaves:
 *  1. the shop has a pixel id and an access token (without them this is a no-op);
 *  2. this browser's consent cookie says marketing was accepted, the same rule
 *     the pixel follows, checked here again and not taken from the request body;
 *  3. the request carries the token of Mollie's redirect for this order. The
 *     order number alone is not enough: people share it, and without this
 *     somebody else could have a stranger's order reported from their browser;
 *  4. the order is paid, and paid less than 7 days ago.
 *
 * The answer is 204 in every case, so it never says whether an order number
 * exists. Everything about the customer comes from the order row, nothing
 * personal is accepted from the browser.
 */
export const dynamic = 'force-dynamic';

const RATE_LIMIT = 10;
const RATE_WINDOW = 600;
const PAID = ['paid', 'processing', 'shipped', 'delivered'];

type Line = { slug?: string; sku?: string; title: string; quantity: number; unitPrice?: number; discount?: number; coupon?: number; lineTotal: number };

const done = () => new NextResponse(null, { status: 204 });

/** The Meta ad click id kept with the order (supabase/0080). Best effort: null when the column is not there. */
async function storedClickId(supabase: SupabaseClient, orderId: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.from('orders').select('fbclid').eq('id', orderId).maybeSingle();
    return error || !data ? null : ((data as { fbclid?: string | null }).fbclid ?? null);
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const pixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID;
  const accessToken = process.env.META_CAPI_ACCESS_TOKEN;
  if (!pixelId || !accessToken) return done();

  const cookies = request.headers.get('cookie');
  if (!marketingConsent(cookies)) return done();

  const ip = getClientIp(request);
  const limit = await rateLimit(`meta-purchase:${ip}`, RATE_LIMIT, RATE_WINDOW);
  if (!limit.ok) return tooManyRequests(RATE_WINDOW);

  let body: { order?: unknown; mt?: unknown };
  try {
    body = await request.json();
  } catch {
    return done();
  }
  const orderNumber = typeof body?.order === 'string' ? body.order : '';
  const token = typeof body?.mt === 'string' ? body.mt : '';
  if (!/^AS24-\d{2}-[A-Z0-9]{6}$/.test(orderNumber) || !/^[A-Za-z0-9_-]{32}$/.test(token)) return done();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.storage_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.storage_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return done();

  try {
    const supabase = createClient(url, key);
    const { data: order } = await supabase
      .from('orders')
      .select('id, order_number, status, total_inc, items, email, phone, country, paid_at')
      .eq('order_number', orderNumber)
      .maybeSingle();
    if (!order || !metaPurchaseTokenValid(order.id, token)) return done();

    const paidAtMs = order.paid_at ? new Date(order.paid_at).getTime() : NaN;
    if (!PAID.includes(order.status) || !Number.isFinite(paidAtMs)) return done();

    const lines = (Array.isArray(order.items) ? order.items : []) as Line[];
    // Meta's own click cookie when its script ran; otherwise the ad click id the order remembers.
    const fbc = cleanFbc(readCookie(cookies, '_fbc')) ?? fbcFromClickId(await storedClickId(supabase, order.id), paidAtMs);

    await sendPurchase(
      {
        orderNumber: order.order_number,
        value: Number(order.total_inc),
        paidAt: Math.floor(paidAtMs / 1000),
        // Same ids and prices as the pixel's purchase on /bedankt, so both reports describe one basket.
        items: lines.map((l) => ({
          id: l.slug ?? l.sku ?? l.title,
          quantity: l.quantity,
          price: l.unitPrice != null ? l.unitPrice - ((l.discount ?? 0) + (l.coupon ?? 0)) / l.quantity : l.lineTotal / l.quantity,
        })),
        // No query string: the order number and the token stay out of it.
        sourceUrl: `${SITE_CONFIG.domain}/bedankt`,
        email: order.email,
        phone: order.phone,
        country: order.country,
        ip,
        userAgent: request.headers.get('user-agent'),
        fbp: readCookie(cookies, '_fbp'),
        fbc,
      },
      { pixelId, accessToken, testEventCode: process.env.META_CAPI_TEST_EVENT_CODE },
    );
  } catch (error) {
    // The customer has paid and is reading the confirmation: a failed report is ours to notice, never theirs.
    console.error('[meta] purchase route failed', error instanceof Error ? error.name : 'unknown');
  }
  return done();
}
