import 'server-only';
import { createHmac, timingSafeEqual } from 'crypto';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { readCompany, type Company } from '@/lib/company';
import { normalEmail } from '@/lib/marketing/unsubscribeToken';
import { reviewsDb } from '@/lib/reviews';

/**
 * A trade account is a row in the CRM's leads table (source `vakhandel`) that
 * the office approved. No password is stored: the personal code is an HMAC of
 * the row and its address, and it goes out by mail. Every request reads the row
 * again, so withdrawing an account takes effect at once.
 */
export const TRADE_SOURCE = 'vakhandel';
export const TRADE_ASKED = 'Vakhandelaccount aangevraagd';
export const TRADE_APPROVED = 'Vakhandelaccount goedgekeurd';
export const TRADE_REFUSED = 'Vakhandelaccount afgewezen';

export const TRADE_COOKIE = 'vak_session';
export const TRADE_MAX_AGE = 60 * 60 * 24 * 30;

export interface TradeAccount { id: string; email: string; name: string | null; phone: string | null; service: string; company: Company; created_at: string }

const secret = () => process.env.REVIEW_SECRET || process.env.ORDER_WEBHOOK_SECRET || '';
export const tradeReady = () => secret().length >= 16 && Boolean(reviewsDb());

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const mac = (what: string) => createHmac('sha256', secret()).update(`trade:v1:${what}`).digest();
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const bare = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const tradeCode = (a: { id: string; email: string }) =>
  `VAK-${Array.from(mac(`code:${a.id}:${normalEmail(a.email)}`).subarray(0, 10), (b) => ALPHABET[b % ALPHABET.length]).join('')}`;
export const tradeCodeValid = (a: { id: string; email: string }, code: string) => {
  const given = bare(code);
  return /^[A-Z0-9]+$/.test(given) && same(bare(tradeCode(a)), given);
};

/** The link in the office's mail. Only the office gets it; it opens one application. */
export const officeToken = (id: string) => mac(`office:${id}`).toString('base64url').slice(0, 32);
export const officeTokenValid = (id: string, token: string) =>
  secret().length >= 16 && UUID.test(id) && /^[\w-]{32}$/.test(token) && same(officeToken(id), token);

const COLUMNS = 'id, email, name, phone, service, status, scenario, created_at';
type Row = { id: string; email: string | null; name: string | null; phone: string | null; service: string | null; status: string | null; scenario: string | null; created_at: string };
const account = (r: Row | null): TradeAccount | null => {
  const company = readCompany(r?.scenario);
  return r?.email && company ? { id: r.id, email: r.email, name: r.name, phone: r.phone, service: r.service ?? '', company, created_at: r.created_at } : null;
};

export async function accountById(id: string): Promise<TradeAccount | null> {
  const db = reviewsDb();
  if (!db || !UUID.test(id)) return null;
  const { data, error } = await db.from('leads').select(COLUMNS).eq('id', id).eq('source', TRADE_SOURCE).maybeSingle();
  if (error) console.error('Trade account not read', error.code);
  return account(data as Row | null);
}

/** The newest application of this address; throws when the database does not answer, so nobody is added twice. */
export async function accountByEmail(email: string): Promise<TradeAccount | null> {
  const db = reviewsDb();
  if (!db) throw new Error('database not configured');
  const { data, error } = await db.from('leads').select(COLUMNS).eq('source', TRADE_SOURCE).eq('email', normalEmail(email)).order('created_at', { ascending: false }).limit(1);
  if (error) throw new Error(`leads ${error.code}`);
  return account((data?.[0] as Row | undefined) ?? null);
}

export const newTradeSession = (id: string) => {
  const body = `${Math.floor(Date.now() / 1000) + TRADE_MAX_AGE}.${id}`;
  return `${body}.${mac(`session:${body}`).toString('hex')}`;
};
export function tradeSessionId(value: string | undefined): string | null {
  const [exp, id, sig] = (value ?? '').split('.');
  if (secret().length < 16 || !exp || !id || !sig || !(Number(exp) > Date.now() / 1000)) return null;
  return same(mac(`session:${exp}.${id}`).toString('hex'), sig) ? id : null;
}

/** The approved garage or locksmith behind this request, or null. */
export const currentPartner = cache(async (): Promise<TradeAccount | null> => {
  const id = tradeSessionId((await cookies()).get(TRADE_COOKIE)?.value);
  const a = id ? await accountById(id) : null;
  return a?.service === TRADE_APPROVED ? a : null;
});
