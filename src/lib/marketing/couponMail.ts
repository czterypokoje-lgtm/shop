import { SITE_CONFIG } from '@/config/site.config';
import { COUPON_AMOUNT, COUPON_TERMS } from '@/lib/coupon';
import { renderEmail } from '@/lib/mailHtml';

const REASON = 'U ontvangt deze e-mail omdat u in onze webshop om een kortingscode heeft gevraagd en ermee instemde dat wij u mogen mailen.';
const REASON_ONCE = 'U ontvangt deze e-mail eenmalig, omdat u in onze webshop om een kortingscode heeft gevraagd.';

/** The code itself (asked for a moment ago), or the one reminder a few days later (src/lib/marketing/flows.ts). */
export function couponMail(code: string, unsubscribeUrl: string | null, { campaign, mayMail = true }: { campaign: 'coupon' | 'coupon_reminder'; /** False: only the code was asked for, nothing follows. */ mayMail?: boolean } = { campaign: 'coupon' }) {
  const noLink = 'Afmelden? Antwoord op deze e-mail met "afmelden".';
  const reason = mayMail ? REASON : REASON_ONCE;
  const reminder = campaign === 'coupon_reminder';
  const title = reminder ? `Uw €${COUPON_AMOUNT} korting staat nog klaar` : `Uw €${COUPON_AMOUNT} korting`;
  const intro = reminder
    ? `U vroeg onlangs een kortingscode aan. Die heeft u nog niet gebruikt:`
    : `Bedankt voor uw aanmelding. Dit is uw persoonlijke kortingscode:`;
  const how = 'Vul de code bij het afrekenen in, samen met dit e-mailadres.';
  const help = `Twijfelt u welke sleutel op uw auto past? Antwoord op deze e-mail met uw kenteken en een foto van uw huidige sleutel, dan kijken wij het gratis voor u na. Bellen kan ook: ${SITE_CONFIG.phone}.`;
  const url = `${SITE_CONFIG.domain}/catalogus`;
  const a = SITE_CONFIG.address;
  return {
    subject: `${title}: ${code}`,
    text: `Beste klant,

${intro}

  ${code}

${how}
${COUPON_TERMS}

Naar de webshop: ${url}

${help}

Met vriendelijke groet,
${SITE_CONFIG.name}

---
${reason}
${unsubscribeUrl ? `Afmelden met één klik: ${unsubscribeUrl}` : mayMail ? noLink : ''}

${SITE_CONFIG.fullName}, ${a.street}, ${a.postal} ${a.city} · KvK ${SITE_CONFIG.kvk}
${SITE_CONFIG.email} · ${SITE_CONFIG.phone}`,
    html: renderEmail({
      preheader: `${code}: €${COUPON_AMOUNT} korting op uw bestelling.`,
      title,
      campaign,
      greeting: 'Beste klant,',
      paragraphs: [intro],
      totals: [['Uw code', code, true]],
      cta: { label: 'Naar de webshop', url },
      note: `${how} ${COUPON_TERMS}`,
      after: [help],
      reason: unsubscribeUrl || !mayMail ? reason : `${reason} ${noLink}`,
      unsubscribeUrl: unsubscribeUrl ?? undefined,
    }),
  };
}
