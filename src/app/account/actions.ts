'use server';

import { createHash } from 'crypto';
import { cookies, headers } from 'next/headers';
import { B2B_COOKIE, B2B_MAX_AGE, newSessionValue, passwordMatches } from '@/lib/b2b';
import { normalEmail } from '@/lib/marketing/unsubscribeToken';
import { rateLimit } from '@/lib/rateLimit';
import { accountByEmail, newTradeSession, TRADE_APPROVED, TRADE_COOKIE, TRADE_MAX_AGE, tradeCodeValid, tradeReady } from '@/lib/tradeAccount';

const cookie = (maxAge: number) => ({ httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/', maxAge });

/** A trade account (its own address and code), or the older shared password, which opens the trade catalogue without trade prices. */
export async function loginB2B(email: string, code: string): Promise<{ success: boolean; error?: string }> {
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const address = typeof email === 'string' ? normalEmail(email.slice(0, 160)) : '';
  const tooMany = { success: false, error: 'Te veel pogingen. Probeer het over een uur opnieuw.' };
  if (!(await rateLimit(`b2b-login:${ip}`, 10, 3600)).ok) return tooMany;
  if (address && !(await rateLimit(`b2b-login-mail:${createHash('sha256').update(address).digest('hex')}`, 20, 3600)).ok) return tooMany;

  if (typeof code === 'string' && code.length <= 100) {
    const jar = await cookies();
    try {
      const a = address && tradeReady() ? await accountByEmail(address) : null;
      if (a?.service === TRADE_APPROVED && tradeCodeValid(a, code)) {
        jar.set(TRADE_COOKIE, newTradeSession(a.id), cookie(TRADE_MAX_AGE));
        return { success: true };
      }
    } catch (e) {
      console.error('Trade login failed', e);
      return { success: false, error: 'Inloggen lukt nu niet. Probeer het zo opnieuw.' };
    }
    if (passwordMatches(code)) {
      jar.set(B2B_COOKIE, newSessionValue(), cookie(B2B_MAX_AGE));
      return { success: true };
    }
  }
  return { success: false, error: 'Deze combinatie van e-mailadres en code klopt niet.' };
}

export async function logoutB2B() {
  const jar = await cookies();
  for (const name of [B2B_COOKIE, TRADE_COOKIE]) jar.delete(name);
  return { success: true };
}
