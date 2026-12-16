'use server';

import { createHash } from 'crypto';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { reviewsDb } from '@/lib/reviews';
import { rateLimit } from '@/lib/rateLimit';
import { sendMail, withdrawalReceived, withdrawalNotice } from '@/lib/email';

const clean = (v: FormDataEntryValue | null, max: number) => String(v ?? '').trim().slice(0, max);

/**
 * The online withdrawal function (Richtlijn (EU) 2023/2673, BW 6:230o): the
 * consumer states who they are and which order, presses "Herroeping
 * bevestigen", and gets a receipt on a durable medium with date and time.
 * The receipt goes out whether or not the order is found — the declaration
 * counts from the moment it is sent, not from the moment we match it.
 */
export async function withdraw(formData: FormData) {
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const limit = await rateLimit(`withdraw:${ip}`, 5, 3600);
  if (!limit.ok) redirect('/herroepen?fout=te-vaak');

  const orderNumber = clean(formData.get('order'), 20).toUpperCase().replace(/\s+/g, '');
  const name = clean(formData.get('name'), 120);
  const email = clean(formData.get('email'), 160);
  const items = clean(formData.get('items'), 1000);
  const reason = clean(formData.get('reason'), 1000) || null;
  if (!orderNumber || !name || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !items) redirect('/herroepen?fout=1');

  const receivedAt = new Date();
  let matched = false;
  const db = reviewsDb();
  if (db) {
    const { data } = await db.from('orders').select('id, email, return_requested_at, return_reason').eq('order_number', orderNumber).maybeSingle();
    if (data && data.email.toLowerCase() === email.toLowerCase()) {
      matched = true;
      // The first declaration sets the clock; a repeat only adds to the note.
      const note = [data.return_reason, `${receivedAt.toISOString()} herroeping via site: ${items}${reason ? ` — ${reason}` : ''}`].filter(Boolean).join('\n');
      const { error } = await db.from('orders').update({ return_requested_at: data.return_requested_at ?? receivedAt.toISOString(), return_reason: note.slice(0, 4000) }).eq('id', data.id);
      if (error) console.error('Withdrawal update failed', orderNumber, error);
    }
  }

  const w = { orderNumber, name, email, items, reason, receivedAt, matched };
  // A receipt always goes to the customer of the order. Any other address gets three a day, so this form cannot fill a stranger's inbox.
  const mayMail = matched || (await rateLimit(`withdraw-mail:${createHash('sha256').update(email.toLowerCase()).digest('hex')}`, 3, 86400)).ok;
  const [ack] = await Promise.all([mayMail && sendMail(withdrawalReceived(w)), sendMail(withdrawalNotice(w))]);
  if (mayMail && !ack) console.error('Withdrawal receipt could not be mailed', orderNumber);
  redirect(`/herroepen?ok=${encodeURIComponent(receivedAt.toISOString())}${ack ? '' : mayMail ? '&mail=0' : '&mail=max'}`);
}
