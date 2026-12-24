import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { SITE_CONFIG } from '@/config/site.config';
import { COUPON_CONSENT_VERSION, COUPON_SOURCE, couponEmail } from '@/lib/coupon';
import { couponCode, couponReady } from '@/lib/couponCode';
import { sendMail } from '@/lib/email';
import { consentColumns } from '@/lib/marketing/consent';
import { couponMail } from '@/lib/marketing/couponMail';
import { unsubscribeHeaders } from '@/lib/marketing/runner';
import { formatRef, normalEmail, unsubscribeSecret, unsubscribeToken, type Ref } from '@/lib/marketing/unsubscribeToken';
import { getClientIp, rateLimit, tooManyRequests } from '@/lib/rateLimit';
import { reviewsDb } from '@/lib/reviews';

export const dynamic = 'force-dynamic';

// No quotes, brackets or commas: "X<someone@else.nl" would be a new address to the limiter and an old one to the mail server.
const EMAIL = /^[^\s@<>,;:"'()[\]\\]+@[a-z0-9.-]+\.[a-z]{2,}$/;
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/**
 * "€5 korting": stores the address and mails the code. Ticking the box for tips
 * and offers is optional; only then is consent stored, with its proof, and only
 * then does anything follow the code.
 *
 * The address is stored first; if that fails nothing is sent. The code is never in the answer: anybody can type an
 * address, only its owner can read the mail. And the answer is the same for a
 * known, an unknown and an unsubscribed address, so nobody can use this to find
 * out who our customers are.
 */
export async function POST(request: Request) {
  const sorry = `Het lukt nu niet. Probeer het later opnieuw of bel ${SITE_CONFIG.phone}.`;
  if (!couponReady()) { console.error('Coupon not issued: secrets, mail, database or rate limiter not configured'); return fail(503, sorry); }
  const ip = getClientIp(request);
  if (!(await rateLimit(`korting:${ip}`, 5, 3600)).ok) return tooManyRequests(3600);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail(400, 'Ongeldige aanvraag');
  if (typeof body.company === 'string' && body.company.trim()) return NextResponse.json({ ok: true }); // honeypot

  const email = normalEmail(typeof body.email === 'string' ? body.email.slice(0, 160) : '');
  if (!EMAIL.test(email)) return fail(400, 'Controleer uw e-mailadres.');
  // Somebody else's inbox must not be filled from here, whatever the address the requests come from.
  if (!(await rateLimit(`korting-mail:${createHash('sha256').update(couponEmail(email)).digest('hex')}`, 3, 86400)).ok) return tooManyRequests(86400);

  const code = couponCode(email);
  const db = reviewsDb();
  if (!code || !db) return fail(503, sorry);

  // Somebody who said "no more mail" does not get one because a stranger types the address. (Before 0081 has run there is no list: then nobody is on it.)
  const { data: off } = await db.from('marketing_suppressions').select('email').in('email', [email, couponEmail(email)]).limit(1).maybeSingle();
  if (off) return NextResponse.json({ ok: true });

  const given = consentColumns(body.marketing, ip === 'unknown' ? null : ip);
  const consent = given && { ...given, consent_text_version: COUPON_CONSENT_VERSION };
  const known = await db.from('leads').select('id, consent_marketing').eq('source', COUPON_SOURCE).eq('email', email).limit(1).maybeSingle();
  // Permission given earlier keeps its own date and address: that is the proof. Without a tick nothing about it changes.
  const stored = known.data && consent && !known.data.consent_marketing
    ? await db.from('leads').update(consent).eq('id', known.data.id).select('id').single()
    : known.data ? { data: known.data, error: null }
    // 'contacted': the code has been mailed and there is nobody to call back.
    : await db.from('leads').insert([{ brand: 'Webshop', service: 'Kortingscode', email, source: COUPON_SOURCE, status: 'contacted', ...(consent ?? {}) }]).select('id').single();
  if (known.error || stored.error || !stored.data) {
    console.error('Coupon request not stored', known.error?.code ?? stored.error?.code);
    return fail(503, sorry);
  }

  // Without permission this one mail is all there is, so it has nothing to unsubscribe from.
  const mayMail = Boolean(consent || known.data?.consent_marketing);
  const ref: Ref = { kind: 'l', id: stored.data.id };
  const token = mayMail ? unsubscribeToken(unsubscribeSecret(), ref, email) : null;
  const unsubscribeUrl = token ? `${SITE_CONFIG.domain}/afmelden/${formatRef(ref)}/${token}` : null;
  const mailed = await sendMail({ to: email, ...couponMail(code, unsubscribeUrl, { campaign: 'coupon', mayMail }), headers: unsubscribeUrl ? unsubscribeHeaders(unsubscribeUrl) : undefined });
  return mailed ? NextResponse.json({ ok: true }) : fail(503, sorry);
}
