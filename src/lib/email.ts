import { SITE_CONFIG } from '@/config/site.config';
import { readCompany } from '@/lib/company';
import { SERVICE_LABEL, SERVICE_NEEDS, shipWait, type ServiceOption } from '@/lib/services';
import { renderEmail } from '@/lib/mailHtml';

/**
 * Transactional e-mail.
 *
 * A customer who pays currently receives nothing at all: no order number, no
 * confirmation of what was bought, no statement of the fourteen days they have
 * to change their mind. Sending that confirmation is not optional — BW 6:230v
 * lid 7 requires the trader to confirm the agreement on a durable medium
 * within a reasonable time after the order.
 *
 * Resend is used because it needs one API key and no SDK. Set:
 *
 *   RESEND_API_KEY=re_…
 *   MAIL_FROM="Autosleutel24 <bestellingen@autosleutel24.nl>"   (optional)
 *
 * Without MAIL_FROM, mail goes out from SITE_CONFIG.mail.orders. A customer's
 * reply goes to SITE_CONFIG.mail.support unless a mail names its own reply-to.
 *
 * With no key configured nothing is sent and the failure is logged loudly
 * rather than swallowed — an order that silently sends no confirmation is a
 * complaint waiting to happen, and the log is where that gets noticed.
 */

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

export interface Mail {
  to: string;
  subject: string;
  /** Plain text. Line breaks are turned into paragraphs for the HTML part. */
  text: string;
  /** Branded HTML (src/lib/mailHtml.ts). Without it the text is wrapped in plain paragraphs. */
  html?: string;
  replyTo?: string;
  /** Extra headers, e.g. List-Unsubscribe on marketing mail (src/lib/marketing/runner.ts). */
  headers?: Record<string, string>;
  attachments?: { filename: string; content: Buffer }[];
}

/** Very small text-to-HTML: paragraphs only, everything escaped. */
function asHtml(text: string): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const body = escaped
    .split(/\n{2,}/)
    .map((block) => `<p style="margin:0 0 1em">${block.replace(/\n/g, '<br>')}</p>`)
    .join('');

  return `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:15px;line-height:1.6;color:#0f172a;max-width:600px">${body}</div>`;
}

/** Resolves to Resend's message id (truthy) when accepted, false otherwise. */
export async function sendMail({ to, subject, text, html, replyTo, headers, attachments }: Mail): Promise<string | false> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error(
      `[email] RESEND_API_KEY is not configured — "${subject}" to ${to} was not sent`
    );
    return false;
  }

  const from = process.env.MAIL_FROM ?? `${SITE_CONFIG.name} <${SITE_CONFIG.mail.orders}>`;

  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text,
        html: html ?? asHtml(text),
        reply_to: replyTo ?? SITE_CONFIG.mail.support,
        ...(headers ? { headers } : {}),
        ...(attachments?.length ? { attachments: attachments.map((a) => ({ filename: a.filename, content: a.content.toString('base64') })) } : {}),
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      console.error('[email] provider rejected the message', await res.text());
      return false;
    }
    const json = (await res.json().catch(() => null)) as { id?: string } | null;
    return json?.id || 'sent';
  } catch (error) {
    console.error('[email] send failed', error);
    return false;
  }
}

interface OrderLine {
  title: string;
  quantity: number;
  lineTotal: number;
  /** Supplier's article number; office mail only. */
  supplierCode?: string | null;
  service?: ServiceOption;
  /** Discount code, already taken off lineTotal. */
  coupon?: number;
  /** Product photo (path under the shop or absolute), for the HTML part only. */
  image?: string | null;
}

const euro = (value: number) => `€${value.toFixed(2).replace('.', ',')}`;

/** What we do with this line, for orders placed with a service. */
const lineMeta = (i: OrderLine) =>
  [i.service && i.service !== 'product_only' ? SERVICE_LABEL[i.service] : null, i.coupon ? `kortingscode −${euro(i.coupon)}` : null].filter(Boolean).join(', ') || null;
const serviceNote = (i: OrderLine) => (lineMeta(i) ? ` (${lineMeta(i)})` : '');

/** No number of days when we still have to cut a key first. */
const deliveryLine = (items: OrderLine[]) =>
  shipWait(items.map((i) => i.service)) ? 'Wij verzenden uw bestelling nadat wij de service hebben uitgevoerd.' : 'Uw bestelling is binnen 2 tot 3 werkdagen bij u.';

const oldKeyExpected = (items: OrderLine[]) =>
  items.some((i) => i.service && SERVICE_NEEDS[i.service].oldKey);

/** Where a posted key goes: our own address, the same as for returns (owner, 2026-12-17). */
const { address: our, fullName } = SITE_CONFIG;
const SEND_IN_ADDRESS = `${fullName}\n${our.street}\n${our.postal} ${our.city}`;

function oldKeyInstructions(orderNumber: string): string {
  return [
    'U stuurt uw oude sleutel naar ons op.',
    `Verzendadres:\n${SEND_IN_ADDRESS}`,
    `Vermeld uw bestelnummer (${orderNumber}) en stuur een kopie van uw kentekenbewijs mee. Wij sturen alles binnen twee werkdagen na ontvangst terug.`,
  ].join('\n\n');
}

/**
 * The confirmation the customer gets once Mollie reports the payment as paid.
 *
 * It carries what the law asks for on a durable medium: what was bought, what
 * it cost, where it goes, and the fourteen days — including the fact that a
 * key cut or programmed for their car is excluded from it.
 */
export function orderConfirmation(order: {
  order_number: string;
  name: string;
  email: string;
  street: string;
  postcode: string;
  city: string;
  items: OrderLine[];
  total_inc: number;
  shipping_cost: number;
  needs_technician: boolean;
  /** Personal status page (src/lib/reviewToken.ts orderUrl); absent without a secret. */
  statusUrl?: string | null;
  invoiceNumber?: string | null;
  /** Downloads the pdf (…/factuur/pdf). */
  invoiceUrl?: string | null;
  /** Only read for the company name; the rest of it is the office's. */
  internal_note?: string | null;
}): Mail {
  const company = readCompany(order.internal_note);
  const lines = order.items
    .map((i) => `  ${i.quantity}× ${i.title}${serviceNote(i)} — ${euro(i.lineTotal)}`)
    .join('\n');

  const text = `Beste ${order.name},

Bedankt voor uw bestelling bij ${SITE_CONFIG.name}. Wij hebben uw betaling ontvangen.

Bestelnummer: ${order.order_number}

${lines}

Verzendkosten: ${order.shipping_cost === 0 ? 'gratis' : euro(order.shipping_cost)}
Totaal betaald: ${euro(order.total_inc)} (incl. btw)
Waarvan btw (21%): ${euro(order.total_inc - order.total_inc / 1.21)}
${order.invoiceNumber ? `\nFactuurnummer: ${order.invoiceNumber}${order.invoiceUrl ? `\nFactuur downloaden (pdf): ${order.invoiceUrl}` : ''}\n` : ''}${order.statusUrl ? `\nUw bestelling volgen: ${order.statusUrl}\n` : ''}
Bezorgadres:
${company ? `${company.name}
t.a.v. ` : ''}${order.name}
${order.street}
${order.postcode} ${order.city}

${
  [
    order.needs_technician
      ? 'U heeft gekozen voor een monteurbezoek. Wij bellen u binnen één werkdag om een tijd af te spreken. Houd uw kenteken en een legitimatiebewijs bij de hand — zonder eigendomsbewijs werken wij niet aan een voertuig.'
      : null,
    oldKeyExpected(order.items) ? oldKeyInstructions(order.order_number) : null,
    !order.needs_technician && !oldKeyExpected(order.items)
      ? `${deliveryLine(order.items)} U ontvangt een bericht zodra het pakket onderweg is.`
      : null,
  ].filter(Boolean).join('\n\n')
}

Bedenktijd: u mag de bestelling binnen 14 dagen na ontvangst retourneren, zolang het artikel ongebruikt is. Uit de verpakking halen en bekijken mag. Sleutels die wij op uw verzoek hebben gefreesd of ingeleerd zijn op maat gemaakt en vallen daarbuiten. Is een sleutel ingeleerd (of is dat geprobeerd), gefreesd, geopend of is er elektronica in overgezet, dan is hij niet meer te verkopen en krijgt u bij retour niets terug. De volledige regeling staat op ${SITE_CONFIG.domain}/verzending-en-retour#retour. Herroepen kan online via ${SITE_CONFIG.domain}/herroepen, met het formulier hieronder, of met een gewone e-mail.

Wettelijke garantie: de officiële Europese kennisgeving over uw recht op wettelijke garantie staat op ${SITE_CONFIG.domain}/wettelijke-garantie.

Vragen? Bel ${SITE_CONFIG.phone} of antwoord op deze e-mail.

${SITE_CONFIG.fullName}, ${SITE_CONFIG.address.street}, ${SITE_CONFIG.address.postal} ${SITE_CONFIG.address.city}
KvK ${SITE_CONFIG.kvk}${SITE_CONFIG.btw ? ` · Btw ${SITE_CONFIG.btw}` : ''}
${SITE_CONFIG.email} · ${SITE_CONFIG.domain}

---
Modelformulier voor herroeping
(alleen invullen en terugsturen als u de overeenkomst wilt herroepen)

Aan: ${SITE_CONFIG.fullName}, ${SITE_CONFIG.email}
Ik deel u hierbij mede dat ik onze overeenkomst betreffende de verkoop van de volgende producten herroep:
Bestelnummer: ${order.order_number}
Besteld op / ontvangen op:
Naam:
Adres:
Datum:`;

  const html = renderEmail({
    preheader: `Bestelnummer ${order.order_number} · ${euro(order.total_inc)} betaald`,
    title: 'Bedankt voor uw bestelling',
    campaign: 'order_confirmation',
    greeting: `Beste ${order.name},`,
    paragraphs: [`Wij hebben uw betaling ontvangen. Uw bestelnummer is ${order.order_number}.`],
    items: order.items.map((i) => ({ title: i.title, qty: i.quantity, price: euro(i.lineTotal), meta: lineMeta(i), image: i.image ?? null })),
    totals: [
      ['Verzendkosten', order.shipping_cost === 0 ? 'Gratis' : euro(order.shipping_cost)],
      ['Totaal betaald (incl. btw)', euro(order.total_inc), true],
      ['Waarvan btw (21%)', euro(order.total_inc - order.total_inc / 1.21)],
      ...(order.invoiceNumber ? [['Factuurnummer', order.invoiceNumber] as [string, string]] : []),
    ],
    cta: order.statusUrl ? { label: 'Bestelling volgen', url: order.statusUrl } : undefined,
    note: [
      order.needs_technician ? 'Monteurbezoek: wij bellen u binnen één werkdag om een tijd af te spreken. Houd uw kenteken en een legitimatiebewijs bij de hand.' : null,
      oldKeyExpected(order.items) ? oldKeyInstructions(order.order_number) : null,
      !order.needs_technician && !oldKeyExpected(order.items) ? `${deliveryLine(order.items)} U ontvangt een bericht met track & trace zodra het pakket onderweg is.` : null,
      `Bezorgadres: ${company ? `${company.name}, t.a.v. ` : ''}${order.name}, ${order.street}, ${order.postcode} ${order.city}`,
    ].filter(Boolean).join('\n\n'),
    after: [
      ...(order.invoiceUrl ? [`Uw factuur downloaden (pdf): ${order.invoiceUrl}`] : []),
      `Bedenktijd: u mag de bestelling binnen 14 dagen na ontvangst retourneren, zolang het artikel ongebruikt is. Sleutels die wij op uw verzoek hebben gefreesd of ingeleerd zijn op maat gemaakt en vallen daarbuiten. Herroepen kan via ${SITE_CONFIG.domain}/herroepen; de volledige regeling staat op ${SITE_CONFIG.domain}/verzending-en-retour#retour.`,
      `Uw recht op wettelijke garantie: ${SITE_CONFIG.domain}/wettelijke-garantie`,
    ],
  });

  return {
    to: order.email,
    subject: `Bestelling ${order.order_number} — bevestiging`,
    text,
    html,
  };
}

/** The copy that goes to the office, so an order cannot be missed. */
export function orderNotification(order: {
  order_number: string;
  name: string;
  email: string;
  phone: string | null;
  postcode: string;
  city: string;
  total_inc: number;
  needs_technician: boolean;
  items: OrderLine[];
  kenteken?: string | null;
  internal_note?: string | null;
  /** Where the visit came from, as a line of text (src/lib/orderSource.ts describeSource). Office mail only. */
  source?: string | null;
}): Mail {
  const oldKey = oldKeyExpected(order.items);
  const company = readCompany(order.internal_note);
  const text = `Nieuwe betaalde bestelling: ${order.order_number}

${order.items.map((i) => `  ${i.quantity}× ${i.title}${serviceNote(i)}${i.supplierCode ? `  → bestellen als ${i.supplierCode}` : ''}`).join('\n')}

Totaal: ${euro(order.total_inc)}
${company ? `Bedrijf: ${company.name} — KvK ${company.kvk}${company.btw ? ` — Btw ${company.btw}` : ''}${company.reference ? ` — Referentie ${company.reference}` : ''}
` : ''}Klant: ${order.name} — ${order.email}${order.phone ? ` — ${order.phone}` : ''}
Bezorging: ${order.postcode} ${order.city}${order.kenteken ? `\nKenteken: ${order.kenteken}` : ''}${order.source ? `\nBron: ${order.source}` : ''}
${order.needs_technician ? 'MONTEURBEZOEK — bel de klant binnen één werkdag.' : ''}${oldKey ? '\nOUDE SLEUTEL OPSTUREN — adres staat in de bevestiging aan de klant.' : ''}${order.internal_note?.includes('Sleutelcode:') ? '\nSleutelcode opgegeven: zie het CRM.' : ''}

Open in het CRM: ${SITE_CONFIG.origin}/admin/orders`;

  return {
    to: SITE_CONFIG.mail.orders,
    subject: `${order.needs_technician ? '[MONTEUR] ' : ''}${oldKey ? '[OPSTUREN] ' : ''}Bestelling ${order.order_number} betaald`,
    text,
    replyTo: order.email,
  };
}

/** Where the customer follows the parcel. PostNL needs the postcode in the link. */
export function trackingUrl(carrier: string | null, code: string, postcode = ''): string {
  const c = encodeURIComponent(code.trim());
  const pc = postcode.replace(/\s/g, '').toUpperCase();
  switch ((carrier ?? '').toLowerCase().replace(/[^a-z]/g, '')) {
    case 'postnl': return `https://jouw.postnl.nl/track-and-trace/${c}-${/^\d{4}$/.test(pc) ? 'BE' : 'NL'}-${pc}`;
    case 'dhl': return `https://www.dhl.com/nl-nl/home/tracking/tracking-parcel.html?submit=1&tracking-id=${c}`;
    case 'ups': return `https://www.ups.com/track?loc=nl_NL&tracknum=${c}`;
    case 'gls': return `https://gls-group.com/NL/nl/pakket-volgen?match=${c}`;
    case 'dpd': return `https://tracking.dpd.de/status/nl_NL/parcel/${c}`;
    default: return '';
  }
}

/** Sent once, when the office marks the order shipped in the CRM. */
export function orderShipped(order: {
  order_number: string;
  name: string;
  email: string;
  postcode: string;
  carrier: string | null;
  tracking_code: string;
  reviewUrl?: string | null;
  statusUrl?: string | null;
  /** Downloads the pdf (…/factuur/pdf). */
  invoiceUrl?: string | null;
}): Mail {
  const url = trackingUrl(order.carrier, order.tracking_code, order.postcode);
  const text = `Beste ${order.name},

Uw bestelling ${order.order_number} is onderweg.

Vervoerder: ${order.carrier ?? '—'}
Track & trace: ${order.tracking_code}${url ? `\nVolg uw pakket: ${url}` : ''}${order.statusUrl ? `\nUw bestelling: ${order.statusUrl}` : ''}${order.invoiceUrl ? `\nFactuur downloaden (pdf): ${order.invoiceUrl}` : ''}

Meestal wordt het pakket binnen 1 tot 2 werkdagen bezorgd.
${order.reviewUrl ? `\nTevreden? Na ontvangst kunt u hier een review schrijven, met foto's als u wilt:\n${order.reviewUrl}\n` : ''}
Vragen? Bel ${SITE_CONFIG.phone} of antwoord op deze e-mail.

${SITE_CONFIG.fullName} · ${SITE_CONFIG.domain}`;

  const html = renderEmail({
    preheader: `${order.carrier ?? 'Pakket'} · ${order.tracking_code}`,
    title: 'Uw bestelling is onderweg',
    campaign: 'order_shipped',
    greeting: `Beste ${order.name},`,
    paragraphs: [`Bestelling ${order.order_number} is zojuist verzonden${order.carrier ? ` met ${order.carrier}` : ''}. Meestal wordt het pakket binnen 1 tot 2 werkdagen bezorgd.`],
    totals: [['Track & trace', order.tracking_code]],
    cta: url ? { label: 'Pakket volgen', url } : order.statusUrl ? { label: 'Bestelling bekijken', url: order.statusUrl } : undefined,
    after: [
      ...(order.invoiceUrl ? [`Uw factuur downloaden (pdf): ${order.invoiceUrl}`] : []),
      ...(order.statusUrl && url ? [`Status van uw bestelling: ${order.statusUrl}`] : []),
      ...(order.reviewUrl ? [`Tevreden? Na ontvangst kunt u hier een review schrijven, met foto's als u wilt: ${order.reviewUrl}`] : []),
    ],
  });
  return { to: order.email, subject: `Uw bestelling ${order.order_number} is verzonden`, text, html };
}

/** Timestamp in the customer's own time zone, on every withdrawal mail. */
const stamp = (d: Date) => new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Amsterdam' }).format(d);

export interface Withdrawal {
  orderNumber: string;
  name: string;
  email: string;
  items: string;
  reason: string | null;
  receivedAt: Date;
  /** Whether the order number and e-mail matched an order of ours. */
  matched: boolean;
}

/**
 * The acknowledgement the law requires (BW 6:230o lid 3: the trader confirms
 * receipt of a withdrawal made through the online function on a durable
 * medium, with its content and the moment it was received). Sent whether or
 * not the order was found; what the customer declared is repeated back.
 */
export function withdrawalReceived(w: Withdrawal): Mail {
  const text = `Beste ${w.name},

Wij hebben uw herroeping ontvangen op ${stamp(w.receivedAt)}.

Bestelnummer: ${w.orderNumber}
Artikelen: ${w.items}${w.reason ? `\nToelichting: ${w.reason}` : ''}

Zo gaat het verder:
1. Stuur het artikel binnen 14 dagen ongebruikt, compleet en in de originele verpakking naar ${SITE_CONFIG.fullName}, ${SITE_CONFIG.address.street}, ${SITE_CONFIG.address.postal} ${SITE_CONFIG.address.city}. Vermeld uw bestelnummer. De retourkosten zijn voor uw rekening; verstuur bij voorkeur met track & trace.
2. Wij betalen binnen 14 dagen terug, inclusief de standaard verzendkosten, zodra het artikel binnen is of u heeft aangetoond dat u het heeft verstuurd.

Let op: een sleutel die is ingeleerd (of waarmee dat is geprobeerd), gefreesd of geopend is niet meer te verkopen; daarvoor krijgt u bij retour niets terug. Een sleutel die wij op uw verzoek hebben gefreesd of ingeleerd is op maat gemaakt en valt buiten de bedenktijd.${w.matched ? '' : `\n\nWij konden geen bestelling vinden bij dit bestelnummer en e-mailadres. Wij nemen contact met u op; antwoord gerust op deze e-mail met het juiste bestelnummer.`}

Vragen? Bel ${SITE_CONFIG.phone} of antwoord op deze e-mail.

${SITE_CONFIG.fullName}, ${SITE_CONFIG.address.street}, ${SITE_CONFIG.address.postal} ${SITE_CONFIG.address.city}
KvK ${SITE_CONFIG.kvk}`;
  const html = renderEmail({
    preheader: `Ontvangen op ${stamp(w.receivedAt)}`,
    title: 'Uw herroeping is ontvangen',
    campaign: 'withdrawal_receipt',
    greeting: `Beste ${w.name},`,
    paragraphs: [`Wij hebben uw herroeping ontvangen op ${stamp(w.receivedAt)}.`],
    totals: [['Bestelnummer', w.orderNumber], ['Artikelen', w.items], ...(w.reason ? [['Toelichting', w.reason] as [string, string]] : [])],
    note: `Zo gaat het verder:\n1. Stuur het artikel binnen 14 dagen ongebruikt, compleet en in de originele verpakking naar ${SITE_CONFIG.fullName}, ${SITE_CONFIG.address.street}, ${SITE_CONFIG.address.postal} ${SITE_CONFIG.address.city}. Vermeld uw bestelnummer. De retourkosten zijn voor uw rekening; verstuur bij voorkeur met track & trace.\n2. Wij betalen binnen 14 dagen terug, inclusief de standaard verzendkosten, zodra het artikel binnen is of u heeft aangetoond dat u het heeft verstuurd.`,
    after: [
      'Let op: een sleutel die is ingeleerd (of waarmee dat is geprobeerd), gefreesd of geopend is niet meer te verkopen; daarvoor krijgt u bij retour niets terug. Een sleutel die wij op uw verzoek hebben gefreesd of ingeleerd is op maat gemaakt en valt buiten de bedenktijd.',
      ...(w.matched ? [] : ['Wij konden geen bestelling vinden bij dit bestelnummer en e-mailadres. Wij nemen contact met u op; antwoord gerust op deze e-mail met het juiste bestelnummer.']),
    ],
  });
  return { to: w.email, subject: `Ontvangstbevestiging herroeping — bestelling ${w.orderNumber}`, text, html };
}

/** The office copy, so a refund deadline is never missed. */
export function withdrawalNotice(w: Withdrawal): Mail {
  const text = `HERROEPING ${w.matched ? '' : '(BESTELLING NIET GEVONDEN) '}— ${w.orderNumber}
Ontvangen: ${stamp(w.receivedAt)}
Klant: ${w.name} — ${w.email}
Artikelen: ${w.items}${w.reason ? `\nToelichting: ${w.reason}` : ''}

Terugbetalen binnen 14 dagen na ontvangst van het artikel (of bewijs van verzending).
Open in het CRM: ${SITE_CONFIG.origin}/admin/orders`;
  return { to: SITE_CONFIG.mail.orders, subject: `[HERROEPING] ${w.orderNumber}`, text, replyTo: w.email };
}
