import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { SITE_CONFIG } from '@/config/site.config';
import { sendMail, withdrawalAcknowledgement, withdrawalNotification, type WithdrawalMatch } from '@/lib/email';
import { rateLimit, getClientIp } from '@/lib/rateLimit';
import { checkWithdrawal, formatAmsterdam, withdrawnItems, type WithdrawalStatement } from '@/lib/withdrawal';

/**
 * The withdrawal function behind /herroepen (art. 11a Directive 2011/83/EU,
 * BW 6:230oa). A consumer withdraws here without an account and without a
 * reason; we acknowledge on a durable medium with the statement and the date
 * and time it was made.
 *
 * Every complete statement is accepted. The order is looked up by order
 * number AND e-mail address; only a match is written to the database. A
 * mistyped number still gets the customer their acknowledgement and the
 * office a copy marked "geen match" — a typo must not swallow a withdrawal.
 * The response never says whether the order was found: it reads "ontvangen"
 * either way, so the form cannot be used to probe order numbers.
 *
 * Unlike checkout this does not refuse when rate limiting is unconfigured:
 * a withdrawal the law says we must accept is not something to fail closed on.
 */

export const dynamic = 'force-dynamic';

const IP_LIMIT = 10;
const IP_WINDOW = 3600;
const ORDER_LIMIT = 5;
const ORDER_WINDOW = 86400;

/** The shared 429, with a way out that still counts as a withdrawal. */
function tooMany(windowSeconds: number) {
  return NextResponse.json(
    {
      error: `Er zijn te veel herroepingen achter elkaar verstuurd. Probeer het later opnieuw, of mail uw herroeping naar ${SITE_CONFIG.email} — dat telt net zo goed.`,
    },
    { status: 429, headers: { 'Retry-After': String(windowSeconds) } }
  );
}

/** Finds the order by number and e-mail and records the withdrawal on it. Never throws. */
async function recordOnOrder(s: WithdrawalStatement, receivedAtIso: string): Promise<WithdrawalMatch | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.storage_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.storage_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('[herroepen] Supabase is not configured — withdrawal not recorded on the order');
    return null;
  }

  try {
    const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: order, error } = await db
      .from('orders')
      .select('id, email, status, items, created_at, delivered_at, return_requested_at')
      .eq('order_number', s.orderNumber)
      .maybeSingle();
    if (error) console.error('[herroepen] order lookup failed', error.message);

    // Compared here rather than with ilike, where a % or _ in the address would be a wildcard.
    if (!order || String(order.email ?? '').trim().toLowerCase() !== s.email.toLowerCase()) return null;

    const match: WithdrawalMatch = {
      status: order.status,
      created_at: order.created_at,
      delivered_at: order.delivered_at,
      items: Array.isArray(order.items) ? order.items : [],
      previousRequestAt: order.return_requested_at,
      recorded: false,
    };

    // A return already on record (by the office, the chat agent or an earlier
    // submission) is left alone; the office mail carries this statement.
    if (!order.return_requested_at) {
      const reason = `herroeping via formulier: ${withdrawnItems(s)}${s.reason ? `; ${s.reason}` : ''}`;
      const { error: updateError } = await db
        .from('orders')
        .update({ return_requested_at: receivedAtIso, return_reason: reason.slice(0, 500) })
        .eq('id', order.id)
        .is('return_requested_at', null);
      if (updateError) console.error('[herroepen] could not record withdrawal', s.orderNumber, updateError.message);
      match.recorded = !updateError;
    }
    return match;
  } catch (err) {
    console.error('[herroepen] database step failed', err);
    return null;
  }
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!(await rateLimit(`herroepen:${ip}`, IP_LIMIT, IP_WINDOW)).ok) return tooMany(IP_WINDOW);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Ongeldige aanvraag' }, { status: 400 });
  }
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Ongeldige aanvraag' }, { status: 400 });

  const receivedAt = new Date();
  const receivedAtText = formatAmsterdam(receivedAt);

  // Honeypot: a bot gets the same answer as a person, and nothing is sent.
  if (typeof body.company === 'string' && body.company.trim() !== '') {
    return NextResponse.json({ ok: true, receivedAt: receivedAt.toISOString(), receivedAtText });
  }

  const check = checkWithdrawal(body);
  if (!check.ok) {
    return NextResponse.json({ error: 'Vul de ontbrekende gegevens in.', errors: check.errors }, { status: 400 });
  }
  const statement = check.value;

  // Keyed on order AND e-mail: someone who only knows another customer's order number cannot use up their submissions.
  if (!(await rateLimit(`herroepen:order:${statement.orderNumber}:${statement.email.toLowerCase()}`, ORDER_LIMIT, ORDER_WINDOW)).ok) {
    return tooMany(ORDER_WINDOW);
  }

  const match = await recordOnOrder(statement, receivedAt.toISOString());

  const acknowledged = await sendMail(withdrawalAcknowledgement(statement, receivedAtText));
  const notified = await sendMail(withdrawalNotification(statement, receivedAtText, match, acknowledged));

  // Neither mail went out: the statement may exist nowhere but this request.
  // Decided on the mails only, so the answer cannot reveal whether the order matched.
  if (!acknowledged && !notified) {
    console.error('[herroepen] neither acknowledgement nor office mail was sent', statement.orderNumber);
    return NextResponse.json(
      { error: `Uw herroeping kon niet worden verwerkt. Probeer het opnieuw, of mail hem naar ${SITE_CONFIG.email} of bel ${SITE_CONFIG.phone}.` },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    receivedAt: receivedAt.toISOString(),
    receivedAtText,
    // When false the form says the confirmation follows by hand (the office mail says to send it).
    acknowledged,
  });
}
