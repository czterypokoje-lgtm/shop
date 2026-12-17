import { SITE_CONFIG } from '@/config/site.config';
import { renderEmail } from '@/lib/mailHtml';
import { TRADE_FROM, TRADE_PERCENT } from '@/lib/trade';
import { officeToken, tradeCode, type TradeAccount } from '@/lib/tradeAccount';

/** To the office: somebody asks for a trade account. Nothing happens until the office decides. */
export function tradeRequestMail(a: TradeAccount, note: string) {
  return {
    to: SITE_CONFIG.mail.leads,
    subject: `Vakhandelaccount aangevraagd: ${a.company.name}`,
    replyTo: a.email,
    text: `${a.company.name} vraagt een vakhandelaccount aan (tot ${TRADE_PERCENT}% korting vanaf €${TRADE_FROM}).

KvK: ${a.company.kvk}${a.company.btw ? `\nBtw: ${a.company.btw}` : ''}
Contact: ${a.name ?? '—'} — ${a.email}${a.phone ? ` — ${a.phone}` : ''}
${note ? `\n${note}\n` : ''}
Bekijken en goedkeuren of afwijzen:
${SITE_CONFIG.domain}/vakhandel/${a.id}/${officeToken(a.id)}

Tot die tijd ziet de aanvrager geen vakhandelprijzen.`,
  };
}

/** To the garage, after approval (or when it asks again): the personal code. */
export function tradeCodeMail(a: TradeAccount) {
  const code = tradeCode(a);
  const url = `${SITE_CONFIG.domain}/account`;
  const how = `Log in met dit e-mailadres (${a.email}) en uw code. Vanaf €${TRADE_FROM} aan artikelen (tegen vakhandelprijs) ziet u de korting in uw winkelmand: ${TRADE_PERCENT}%, op enkele artikelen minder. De code is persoonlijk; deel hem niet.`;
  const help = `Vragen? Antwoord op deze e-mail of bel ${SITE_CONFIG.phone}.`;
  return {
    to: a.email,
    subject: 'Uw vakhandelaccount is klaar',
    text: `Beste ${a.name ?? a.company.name},

Uw vakhandelaccount voor ${a.company.name} is goedgekeurd.

Uw code: ${code}

${how}

Inloggen: ${url}

${help}

Met vriendelijke groet,
${SITE_CONFIG.name}

${SITE_CONFIG.fullName}, ${SITE_CONFIG.address.street}, ${SITE_CONFIG.address.postal} ${SITE_CONFIG.address.city} · KvK ${SITE_CONFIG.kvk}`,
    html: renderEmail({
      preheader: `Tot ${TRADE_PERCENT}% korting vanaf €${TRADE_FROM}.`,
      title: 'Uw vakhandelaccount is klaar',
      campaign: 'trade_account',
      greeting: `Beste ${a.name ?? a.company.name},`,
      paragraphs: [`Uw vakhandelaccount voor ${a.company.name} is goedgekeurd.`],
      totals: [['Uw code', code, true]],
      cta: { label: 'Inloggen', url },
      note: how,
      after: [help],
    }),
  };
}
