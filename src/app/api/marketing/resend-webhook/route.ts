import { NextResponse } from 'next/server';
import { suppress } from '@/lib/marketing/store';
import { suppressionFromEvent, svixVerify } from '@/lib/marketing/svix';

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
  const s = suppressionFromEvent(event);
  if (!s) return NextResponse.json({ ignored: true });
  const stored = await suppress(s.email, s.reason, 'resend');
  // 500 makes Resend retry later, e.g. while the table does not exist yet.
  return NextResponse.json({ stored }, { status: stored ? 200 : 500 });
}
