import { NextResponse } from 'next/server';
import { recordEvent, suppress } from '@/lib/marketing/store';
import { marketingEventFromPayload, suppressionFromEvent, svixVerify } from '@/lib/marketing/svix';

export const dynamic = 'force-dynamic';

/**
 * Resend → shop: a hard bounce or a spam complaint puts the address on the
 * suppression list, so no flow ever selects it again. Resend also keeps its
 * own suppression list and will not deliver to it; this one is ours, shared
 * with the CRM, and it is what the flows check before they even try.
 *
 * Set up when the owner approves: Resend dashboard → Webhooks → this URL,
 * events email.bounced and email.complained; its signing secret goes into
 * RESEND_WEBHOOK_SECRET. Without the secret every call is refused.
 */
export async function POST(request: Request) {
  const body = await request.text();
  const ok = svixVerify(
    process.env.RESEND_WEBHOOK_SECRET ?? '',
    {
      id: request.headers.get('svix-id'),
      timestamp: request.headers.get('svix-timestamp'),
      signature: request.headers.get('svix-signature'),
    },
    body
  );
  if (!ok) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  let event: unknown;
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }
  // Every tracked event (delivered, opened, clicked, bounced, complained) goes into the funnel table.
  const tracked = marketingEventFromPayload(event);
  const recorded = tracked ? await recordEvent({ ...tracked, svixId: request.headers.get('svix-id') }) : true;
  const s = suppressionFromEvent(event);
  if (!s) return NextResponse.json({ recorded, ignored: !tracked }, { status: recorded ? 200 : 500 });
  const stored = await suppress(s.email, s.reason, 'resend');
  // 500 makes Resend retry later, e.g. while a table does not exist yet.
  return NextResponse.json({ stored, recorded }, { status: stored && recorded ? 200 : 500 });
}
