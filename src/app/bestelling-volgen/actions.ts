'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { reviewsDb } from '@/lib/reviews';
import { orderUrl } from '@/lib/reviewToken';
import { rateLimit } from '@/lib/rateLimit';

/** Order number + postcode → the signed status page. Both are on the confirmation mail and the parcel. */
export async function findOrder(formData: FormData) {
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const limit = await rateLimit(`order-lookup:${ip}`, 20, 3600);
  if (!limit.ok) redirect('/bestelling-volgen?fout=te-vaak');

  const number = String(formData.get('order') ?? '').trim().toUpperCase().replace(/\s+/g, '');
  const postcode = String(formData.get('postcode') ?? '').toUpperCase().replace(/\s+/g, '');
  const db = reviewsDb();
  if (!/^AS24-\d{2}-[A-Z0-9]{6}$/.test(number) || !/^[1-9]\d{3}([A-Z]{2})?$/.test(postcode) || !db) redirect('/bestelling-volgen?fout=1');

  const { data } = await db.from('orders').select('id, postcode').eq('order_number', number).maybeSingle();
  const url = data && data.postcode.toUpperCase().replace(/\s+/g, '') === postcode ? orderUrl(data.id, '') : null;
  redirect(url || '/bestelling-volgen?fout=1');
}
