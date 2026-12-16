import { NextResponse } from 'next/server';
import { COUPON_REFUSAL, couponRefusal } from '@/lib/couponCode';
import { getClientIp, rateLimit, tooManyRequests } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

/** "Toepassen" in the checkout. Only tells the customer; /api/checkout decides again for itself. */
export async function POST(request: Request) {
  if (!(await rateLimit(`korting-controle:${getClientIp(request)}`, 20, 3600)).ok) return tooManyRequests(3600);
  const body = (await request.json().catch(() => null)) as { email?: unknown; code?: unknown } | null;
  const why = await couponRefusal(String(body?.email ?? '').slice(0, 160), String(body?.code ?? '').slice(0, 40));
  return why
    ? NextResponse.json({ error: COUPON_REFUSAL[why] }, { status: why === 'unavailable' ? 503 : 400 })
    : NextResponse.json({ ok: true });
}
