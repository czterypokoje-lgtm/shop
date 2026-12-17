'use server';

import { createHash } from 'crypto';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { SITE_CONFIG } from '@/config/site.config';
import { companyNote, parseCompany } from '@/lib/company';
import { sendMail } from '@/lib/email';
import { normalEmail } from '@/lib/marketing/unsubscribeToken';
import { getClientIp, rateLimit } from '@/lib/rateLimit';
import { reviewsDb } from '@/lib/reviews';
import { accountByEmail, accountById, officeTokenValid, TRADE_APPROVED, TRADE_ASKED, TRADE_REFUSED, TRADE_SOURCE, tradeReady } from '@/lib/tradeAccount';
import { tradeCodeMail, tradeRequestMail } from '@/lib/tradeMail';

export type ApplyState = { ok: boolean; error?: string };

const EMAIL = /^[^\s@<>,;:"'()[\]\\]+@[a-z0-9.-]+\.[a-z]{2,}$/;
const field = (f: FormData, k: string, max: number) => String(f.get(k) ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, max);
const sorry = `Versturen lukte niet. Probeer het later opnieuw of bel ${SITE_CONFIG.phone}.`;

/**
 * A garage or locksmith asks for an account. It becomes a lead in the CRM and a
 * mail to the office; the applicant gets no mail, so nobody's inbox can be
 * filled from here. An address that is already approved gets its code again,
 * and the answer on screen is the same, so it does not tell who our partners are.
 */
export async function applyTrade(_prev: ApplyState, form: FormData): Promise<ApplyState> {
  if (field(form, 'website', 100)) return { ok: true }; // honeypot
  if (!tradeReady()) { console.error('Trade account: secret or database not configured'); return { ok: false, error: sorry }; }
  const ip = getClientIp(new Request('http://x', { headers: await headers() }));
  if (!(await rateLimit(`vakhandel:${ip}`, 5, 3600)).ok) return { ok: false, error: 'Te veel aanvragen. Bel of app ons even.' };

  const country = form.get('country') === 'BE' ? 'BE' as const : 'NL' as const;
  const company = parseCompany({ name: form.get('companyName'), kvk: form.get('kvk'), btw: form.get('btw') }, country);
  if (!company || typeof company === 'string') return { ok: false, error: company || 'Vul uw bedrijfsgegevens in' };
  const name = field(form, 'name', 120);
  const phone = field(form, 'phone', 40);
  const email = normalEmail(field(form, 'email', 160));
  if (!name || !phone) return { ok: false, error: 'Vul uw naam en telefoonnummer in.' };
  if (!EMAIL.test(email)) return { ok: false, error: 'Controleer uw e-mailadres.' };
  if (!(await rateLimit(`vakhandel-mail:${createHash('sha256').update(email).digest('hex')}`, 3, 86400)).ok) return { ok: false, error: 'Wij hebben uw aanvraag al ontvangen. Bel of app ons als u niets hoort.' };

  try {
    const known = await accountByEmail(email);
    if (known?.service === TRADE_APPROVED) return (await sendMail(tradeCodeMail(known))) ? { ok: true } : { ok: false, error: sorry };
    if (known?.service === TRADE_ASKED) return { ok: true };

    const { data, error } = await reviewsDb()!.from('leads').insert([{
      brand: 'Webshop', service: TRADE_ASKED, name, phone, email, source: TRADE_SOURCE, status: 'new', scenario: companyNote(company),
    }]).select('id, created_at').single();
    if (error || !data) throw new Error(`leads ${error?.code}`);
    const mailed = await sendMail(tradeRequestMail({ id: data.id, email, name, phone, service: TRADE_ASKED, company, created_at: data.created_at }, field(form, 'note', 1000)));
    if (!mailed) console.error('Trade application stored, but the office was not mailed', data.id);
    return { ok: true };
  } catch (e) {
    console.error('Trade application failed', e);
    return { ok: false, error: sorry };
  }
}

export type DecideState = { message: string } | null;

/** The two buttons behind the link in the office's mail. A POST, so a mail scanner that opens the link approves nobody. */
export async function decideTrade(_prev: DecideState, form: FormData): Promise<DecideState> {
  const id = String(form.get('id') ?? '');
  if (!officeTokenValid(id, String(form.get('token') ?? ''))) return { message: 'Deze link klopt niet.' };
  const a = await accountById(id);
  const db = reviewsDb();
  if (!a || !db) return { message: 'Aanvraag niet gevonden, of de database is niet bereikbaar.' };
  const yes = form.get('decision') === 'yes';
  const { error } = await db.from('leads').update({ service: yes ? TRADE_APPROVED : TRADE_REFUSED, status: yes ? 'contacted' : 'rejected' }).eq('id', id);
  if (error) { console.error('Trade decision not stored', error.code); return { message: 'Opslaan lukte niet. Probeer het opnieuw.' }; }
  revalidatePath('/vakhandel/[id]/[token]', 'page');
  if (!yes) return { message: 'Geen toegang. De klant krijgt hierover geen e-mail.' };
  return { message: (await sendMail(tradeCodeMail(a))) ? `Goedgekeurd. De code is gemaild naar ${a.email}.` : 'Goedgekeurd, maar de e-mail is niet verstuurd. Stuur de code hierboven zelf door.' };
}
