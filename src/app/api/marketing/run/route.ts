import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { SITE_CONFIG } from '@/config/site.config';
import { getProductBySlug } from '@/lib/catalog';
import { sendMail } from '@/lib/email';
import { reviewToken, orderUrl } from '@/lib/reviewToken';
import { runMarketing } from '@/lib/marketing/runner';
import { claimSend, loadSnapshot, markSendFailed, markSendProvider, maskEmail } from '@/lib/marketing/store';
import { unsubscribeSecret } from '@/lib/marketing/unsubscribeToken';

export const dynamic = 'force-dynamic';

/**
 * Daily run of the marketing flows. NOT scheduled: nothing in vercel.json
 * calls it. When the owner approves, a cron is added and two variables are
 * set (MARKETING_MAIL_ENABLED=true, MARKETING_FLOWS=<names>); until then a call
 * only returns the plan, exactly like scripts/marketing-dry-run.mts.
 *
 * Auth: "Authorization: Bearer <CRON_SECRET>" (what Vercel Cron sends).
 * ?dry=1 always plans without sending. Addresses in the answer are masked.
 */
const authorised = (request: Request) => {
  const secret = process.env.CRON_SECRET ?? '';
  const given = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  return secret.length >= 16 && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
};

export async function GET(request: Request) {
  if (!authorised(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const dryRun = new URL(request.url).searchParams.get('dry') === '1';
  try {
    const result = await runMarketing(
      {
        env: process.env,
        // Product photos for the HTML part: looked up here, never stored on the order.
        loadSnapshot: async () => {
          const s = await loadSnapshot();
          for (const o of s.orders) if (Array.isArray(o.items)) for (const l of o.items) if (l.slug && !l.image) l.image = getProductBySlug(l.slug, true)?.image ?? null;
          return s;
        },
        planOptions: {
          categoryOf: (slug) => getProductBySlug(slug, true)?.category ?? null,
          linkSecret: unsubscribeSecret(),
          resumeUrl: (id) => { const u = orderUrl(id, SITE_CONFIG.domain); return u ? `${u}/hervatten` : null; },
          reviewUrl: (id) => {
            const t = reviewToken(id);
            return t ? `${SITE_CONFIG.domain}/review/${id}/${t}` : null;
          },
        },
        send: (mail, headers) => sendMail({ to: mail.to, subject: mail.subject, text: mail.text, html: mail.html, headers }),
        claim: claimSend,
        markFailed: markSendFailed,
        markSent: markSendProvider,
      },
      { dryRun }
    );
    return NextResponse.json({
      enabled: result.enabled,
      dryRun: result.dryRun || result.enabled.length === 0,
      sent: result.sent,
      failed: result.failed,
      decisions: result.decisions
        .filter((d) => d.status !== 'later')
        .map((d) => ({ flow: d.flow, ref: d.ref, email: maskEmail(d.email), status: d.status, reason: d.reason })),
    });
  } catch (e) {
    console.error('Marketing run failed — nothing sent', e);
    return NextResponse.json({ error: 'run failed, nothing sent', detail: (e as Error).message }, { status: 500 });
  }
}
