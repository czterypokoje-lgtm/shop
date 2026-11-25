import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { reviewsDb } from '@/lib/reviews';

export const dynamic = 'force-dynamic';

/**
 * Monthly (vercel.json): applies the retention promise from the privacy
 * policy — 2 years for customer data, 7 for invoices — by calling the database
 * function in supabase/0083_retention.sql. An individual erasure request is
 * the same function with an address, run by the office in the SQL editor.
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
  if (!db) return NextResponse.json({ error: 'database not configured' }, { status: 503 });
  const { data, error } = await db.rpc('anonymise_customer_data');
  if (error) {
    console.error('Retention run failed', error);
    return NextResponse.json({ error: /does not exist/i.test(error.message) ? 'run supabase/0083_retention.sql' : error.message }, { status: 500 });
  }
  const row = Array.isArray(data) ? data[0] : data;
  console.log('Retention run', JSON.stringify(row));
  return NextResponse.json(row ?? { orders_done: 0, leads_done: 0, invoices_done: 0 });
}
