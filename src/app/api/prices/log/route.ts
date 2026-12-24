import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { reviewsDb } from '@/lib/reviews';
import { getShopProducts, overridesHealthy } from '@/lib/shopCatalog';

export const dynamic = 'force-dynamic';

/**
 * Daily (vercel.json): stores today's consumer price of every article on sale in
 * price_history (supabase/0085), so that a former price can later be our own
 * lowest price of the last 30 days. Changes nothing in the shop.
 * Auth: "Authorization: Bearer <CRON_SECRET>", as Vercel Cron sends it.
 */
const authorised = (request: Request) => {
  const secret = process.env.CRON_SECRET ?? '';
  const given = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  return secret.length >= 16 && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
};

export async function GET(request: Request) {
  if (!authorised(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const db = reviewsDb();
  // Without the office's prices the catalogue falls back to the margin rule: a price nobody paid must not be logged.
  if (!db || !(await overridesHealthy())) return NextResponse.json({ error: 'database not available' }, { status: 503 });

  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());
  const rows = (await getShopProducts('public')).map((p) => ({ slug: p.slug, day, price: p.price }));
  // A second run on the same day keeps the first price.
  const { error } = await db.from('price_history').upsert(rows, { onConflict: 'slug,day', ignoreDuplicates: true });
  if (error) {
    console.error('Price log failed', error);
    return NextResponse.json({ error: /does not exist|schema cache/i.test(error.message) ? 'run supabase/0085_price_history.sql' : error.message }, { status: 500 });
  }
  return NextResponse.json({ day, logged: rows.length });
}
