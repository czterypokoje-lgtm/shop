import { SITE_CONFIG } from '@/config/site.config';
import { formatRef, normalEmail, unsubscribeToken, type Ref } from './unsubscribeToken';
import { renderEmail } from '@/lib/mailHtml';
import { COUPON_SOURCE } from '@/lib/coupon';
import { couponMail } from './couponMail';

/**
 * The three automatic marketing mails, as one pure planner.
 *
 * planMarketing() takes a snapshot of the data (orders, leads, reviews, the
 * suppression list, what was sent before) and returns, per candidate, whether
 * it would get a mail today and why or why not. It sends nothing and touches
 * no network; the runner (runner.ts) decides whether anything is sent, and the
 * dry-run script prints the same plan for a human to read.
 *
 * Rules every flow shares (each one has a check in scripts/check-marketing.mts):
 *   - consent: the order or lead itself carries consent_marketing = true,
 *     given through an unticked box (Telecommunicatiewet 11.7 lid 1). Past
 *     shop customers without it get nothing: the existing-customer exception
 *     (lid 4) needs an opt-out offered when the address was collected, and the
 *     old checkout offered none.
 *   - suppression: an address that unsubscribed, complained (marked as spam)
 *     or hard-bounced is never selected again, by any flow, from any record.
 *   - once: one mail per flow per order/lead, ever.
 *   - frequency: at most one marketing mail per address per 14 days.
 *   - a daily cap (25, the playbook's number) across all flows.
 *   - no unsubscribe link (secret missing) = no mail.
 *   - a backlog window: when the switch is first turned on, only orders and
 *     leads that became due in the last days are mailed, not two years of them.
 *
 * Texts: no price, discount, delivery time or guarantee — none is confirmed.
 * The one exception is coupon_reminder: the customer asked for that code (src/lib/coupon.ts).
 * Turkish translations for the owner are in docs/email-marketing.md.
 */

export type FlowId = 'abandoned_checkout' | 'program_help' | 'review_request' | 'spare_key' | 'battery' | 'lead_followup' | 'coupon_reminder';
export const FLOW_IDS: FlowId[] = ['abandoned_checkout', 'program_help', 'review_request', 'lead_followup', 'coupon_reminder', 'spare_key', 'battery'];

export interface OrderLine { slug?: string; title: string; quantity?: number; image?: string | null; service?: string }

export interface OrderRow {
  id: string;
  order_number: string;
  status: string;
  email: string;
  name: string;
  items: OrderLine[] | unknown;
  created_at: string;
  paid_at?: string | null;
  shipped_at?: string | null;
  delivered_at?: string | null;
  return_requested_at?: string | null;
  refunded_at?: string | null;
  /** Absent until supabase/0081_marketing_consent.sql has run: then nobody qualifies. */
  consent_marketing?: boolean | null;
  consent_at?: string | null;
}

export interface LeadRow {
  id: string;
  created_at: string;
  name?: string | null;
  email?: string | null;
  brand?: string | null;
  model?: string | null;
  status?: string | null;
  /** COUPON_SOURCE: asked for the discount code, never for a price. */
  source?: string | null;
  quoted_price?: number | string | null;
  retracted_at?: string | null;
  consent_marketing?: boolean | null;
  consent_at?: string | null;
}

export type SuppressionReason = 'unsubscribed' | 'complained' | 'bounced';
export interface SuppressionRow { email: string; reason: SuppressionReason; created_at: string }
export interface SendRow { flow: FlowId; ref: string; email: string; sent_at: string }

export interface Snapshot {
  now: Date;
  orders: OrderRow[];
  leads: LeadRow[];
  /** Orders with at least one review in product_reviews. */
  reviewedOrderIds: string[];
  suppressions: SuppressionRow[];
  sends: SendRow[];
}

export interface PlanOptions {
  /** The signed page that puts an unpaid order back in the basket (/bestelling/<id>/<token>/hervatten), null without a secret. */
  resumeUrl?: (orderId: string) => string | null;
  /** Catalogue category of a product slug (src/lib/catalog.ts), null when unknown. */
  categoryOf: (slug: string) => string | null;
  /** The discount code that belongs to an address (src/lib/couponCode.ts); without it no reminder is sent. */
  couponCode?: (email: string) => string | null;
  /** MARKETING_LINK_SECRET; empty = no unsubscribe link = nothing is sent. */
  linkSecret: string;
  /** The personal review page for an order (/review/<id>/<token>), null without REVIEW_SECRET. */
  reviewUrl: (orderId: string) => string | null;
  siteUrl?: string;
  dailyCap?: number;
}

export interface Mail { to: string; subject: string; text: string; html?: string; unsubscribeUrl: string }

export interface Decision {
  flow: FlowId;
  ref: string;
  email: string;
  /** send = would be mailed today; skip = due but stopped; later = not due (yet / any more). */
  status: 'send' | 'skip' | 'later';
  reason: string;
  mail?: Mail;
}

/* ── timing (all (V) in the playbook: assumptions, to be tuned) ──────────── */

const DAY = 24 * 60 * 60 * 1000;
export const TIMING = {
  /** Review: 6 days after delivery (playbook 5-7), or 8 days after shipping when delivery is not recorded. */
  reviewAfterDelivery: 6,
  reviewAfterShipping: 8,
  /** Spare key: 30 days after the order arrived (playbook 4.1). */
  spareKeyAfter: 30,
  /** Battery: 11 months after a housing was bought (playbook 4.2). */
  batteryAfter: 330,
  /** Lead: 2 days after the request, if nothing came of it (playbook 1.2: one follow-up). */
  leadAfter: 2,
  /** Discount code asked for but not used: one reminder after 3 days. */
  couponAfter: 3,
  /** Unfinished checkout: 2 hours after the order was created and never paid. One mail, no discount. */
  abandonedAfterHours: 2,
  /** Help with the key: 3 days after it arrived, for a key or housing bought without one of our services. */
  programHelpAfter: 3,
  /** How long after becoming due a mail may still go out. Older ones are let go. */
  window: { abandoned_checkout: 3, program_help: 7, review_request: 10, spare_key: 14, battery: 30, lead_followup: 5, coupon_reminder: 5 } as Record<FlowId, number>,
  /** One marketing mail per address per this many days. */
  minGapDays: 14,
};
export const DAILY_CAP = 25;

/** Car-key categories (a spare-key reminder makes sense) and the housing one (battery tip). */
export const KEY_CATEGORIES = ['afstandsbedieningen', 'transpondersleutels', 'smart-keys', 'universal-remotes', 'sleutels-zonder-chip', 'motorsleutels'];
export const HOUSING_CATEGORIES = ['behuizingen'];

const PAID = ['paid', 'processing', 'shipped', 'delivered'];
const LEAD_OPEN = ['new', 'qualified', 'contacted'];

const time = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : NaN);
const firstName = (name: string | null | undefined) => (name ?? '').trim().split(/\s+/)[0] || '';
const greeting = (name: string | null | undefined) => (firstName(name) ? `Beste ${firstName(name)},` : 'Beste klant,');
const linesOf = (o: OrderRow): OrderLine[] => (Array.isArray(o.items) ? (o.items as OrderLine[]) : []);
/** When the parcel was (probably) there: delivered, else shipped + 2 days, else paid + 5 days. */
const arrivedAt = (o: OrderRow) =>
  Number.isFinite(time(o.delivered_at)) ? time(o.delivered_at)
  : Number.isFinite(time(o.shipped_at)) ? time(o.shipped_at) + 2 * DAY
  : Number.isFinite(time(o.paid_at)) ? time(o.paid_at) + 5 * DAY
  : NaN;

/* ── the mails ───────────────────────────────────────────────────────────── */

function footer(reason: string, unsubscribeUrl: string): string {
  const a = SITE_CONFIG.address;
  return `---
${reason}
Afmelden met één klik: ${unsubscribeUrl}

${SITE_CONFIG.fullName}, ${a.street}, ${a.postal} ${a.city} · KvK ${SITE_CONFIG.kvk}
${SITE_CONFIG.email} · ${SITE_CONFIG.phone}`;
}

const orderReason = (o: OrderRow) =>
  `U ontvangt deze e-mail omdat u bij uw bestelling ${o.order_number} heeft aangegeven dat wij u hierover mogen mailen.`;
const leadReason = 'U ontvangt deze e-mail omdat u bij uw aanvraag heeft aangegeven dat wij u mogen mailen.';

export const MAILS = {
  abandoned_checkout(o: OrderRow, resumeUrl: string, unsubscribeUrl: string) {
    const lines = linesOf(o).map((l) => `  ${l.quantity ?? 1}× ${l.title}`).join('\n');
    return {
      subject: `Uw bestelling ${o.order_number} staat nog klaar`,
      text: `${greeting(o.name)}

U heeft een bestelling bij ons klaargezet, maar de betaling is niet afgerond. Dat gebeurt vaker: de bank-app die niet opent, een telefoon die ertussen komt. Uw artikelen staan nog voor u klaar:

${lines}

Bestelling afronden: ${resumeUrl}

Twijfelt u of dit de juiste sleutel is? Antwoord op deze e-mail met uw kenteken en een foto van uw huidige sleutel, dan kijken wij het voor u na voordat u betaalt. Bellen kan ook: ${SITE_CONFIG.phone}.

Heeft u de bestelling inmiddels elders geregeld, of wilt u hem niet meer? Dan hoeft u niets te doen; er is niets afgeschreven.

Met vriendelijke groet,
${SITE_CONFIG.name}

${footer(orderReason(o), unsubscribeUrl)}`,
      html: renderEmail({
        preheader: 'Uw artikelen staan nog klaar; er is niets afgeschreven.',
        title: 'Uw bestelling staat nog klaar',
        campaign: 'abandoned_checkout',
        greeting: greeting(o.name),
        paragraphs: ['U heeft een bestelling bij ons klaargezet, maar de betaling is niet afgerond. Dat gebeurt vaker: de bank-app die niet opent, een telefoon die ertussen komt. Uw artikelen staan nog voor u klaar:'],
        items: linesOf(o).map((l) => ({ title: l.title, qty: l.quantity ?? 1, price: '', image: l.image ?? null })),
        cta: { label: 'Bestelling afronden', url: resumeUrl },
        note: `Twijfelt u of dit de juiste sleutel is? Antwoord op deze e-mail met uw kenteken en een foto van uw huidige sleutel, dan kijken wij het voor u na voordat u betaalt. Bellen kan ook: ${SITE_CONFIG.phone}.`,
        after: ['Heeft u de bestelling inmiddels elders geregeld, of wilt u hem niet meer? Dan hoeft u niets te doen; er is niets afgeschreven.'],
        reason: orderReason(o), unsubscribeUrl,
      }),
    };
  },
  /**
   * The mail a customer needs on the day the box is opened: a key out of the
   * box does not start the car until it is programmed, and a housing needs
   * the old electronics moved over. Says where the guide is and that help is
   * one WhatsApp away — before it becomes a "doesn't work" return.
   */
  program_help(o: OrderRow, kind: 'key' | 'housing', product: string, guideUrl: string, unsubscribeUrl: string) {
    const key = kind === 'key';
    const subject = key ? 'Is uw sleutel al ingeleerd?' : 'Lukt het overzetten van uw sleutelbehuizing?';
    const intro = key
      ? `Een paar dagen geleden is uw ${product} bezorgd. Een sleutel uit de doos opent vaak al de deur, maar de auto start pas als de transponder op uw auto is ingeleerd. Dat gebeurt altijd aan de auto zelf.`
      : `Een paar dagen geleden is uw ${product} bezorgd. De elektronica en de transponder van uw oude sleutel gaan over in de nieuwe behuizing; voor de meeste modellen is dat een kwartiertje werk.`;
    const guide = key ? 'Hoe inleren werkt, en bij welke merken u het zelf kunt doen, staat in onze uitleg:' : 'Stap voor stap, met foto’s, staat in onze uitleg:';
    const help = `Komt u er niet uit? Stuur een WhatsApp met een foto, dan kijken wij mee (${SITE_CONFIG.phone}). Lukt het niet zelf, dan ${key ? 'komt onze monteur naar uw auto om de sleutel in te leren' : 'zetten wij de elektronica voor u over'}.`;
    return {
      subject,
      text: `${greeting(o.name)}

${intro}

${guide}
${guideUrl}

${help}

Werkt alles al? Dan hoeft u niets te doen. Fijn dat u voor ons koos.

Met vriendelijke groet,
${SITE_CONFIG.name}

${footer(orderReason(o), unsubscribeUrl)}`,
      html: renderEmail({
        preheader: key ? 'De auto start pas als de transponder is ingeleerd. Zo doet u dat.' : 'Zo zet u de elektronica over, stap voor stap.',
        title: subject,
        campaign: 'program_help',
        greeting: greeting(o.name),
        paragraphs: [intro, guide],
        items: linesOf(o).map((l) => ({ title: l.title, qty: l.quantity ?? 1, price: '', image: l.image ?? null })),
        cta: { label: key ? 'Uitleg: sleutel inleren' : 'Uitleg: behuizing vervangen', url: guideUrl },
        note: help,
        after: ['Werkt alles al? Dan hoeft u niets te doen. Fijn dat u voor ons koos.'],
        reason: orderReason(o), unsubscribeUrl,
      }),
    };
  },
  review_request(o: OrderRow, reviewUrl: string, unsubscribeUrl: string) {
    return {
      subject: `Hoe bevalt uw bestelling ${o.order_number}?`,
      text: `${greeting(o.name)}

Een paar dagen geleden heeft u uw bestelling ${o.order_number} ontvangen. Bent u tevreden, of juist niet? Wij horen het graag. Een korte, eerlijke review helpt andere automobilisten de juiste sleutel te kiezen.

Review schrijven: ${reviewUrl}

Werkt er iets niet zoals verwacht? Antwoord dan op deze e-mail, dan kijken wij met u mee.

Met vriendelijke groet,
${SITE_CONFIG.name}

${footer(orderReason(o), unsubscribeUrl)}`,
      html: renderEmail({
        preheader: 'Een korte, eerlijke review helpt andere automobilisten.',
        title: `Hoe bevalt uw bestelling?`,
        campaign: 'review_request',
        greeting: greeting(o.name),
        paragraphs: [`Een paar dagen geleden heeft u uw bestelling ${o.order_number} ontvangen. Bent u tevreden, of juist niet? Wij horen het graag. Een korte, eerlijke review helpt andere automobilisten de juiste sleutel te kiezen.`],
        items: linesOf(o).map((l) => ({ title: l.title, qty: l.quantity ?? 1, price: '', image: l.image ?? null })),
        cta: { label: 'Review schrijven', url: reviewUrl },
        after: ['Werkt er iets niet zoals verwacht? Antwoord dan op deze e-mail, dan kijken wij met u mee.'],
        reason: orderReason(o), unsubscribeUrl,
      }),
    };
  },
  spare_key(o: OrderRow, product: string, unsubscribeUrl: string) {
    return {
      subject: 'Heeft u al een reservesleutel?',
      text: `${greeting(o.name)}

Vorige maand kocht u bij ons: ${product}. Wij hopen dat alles naar wens werkt.

Veel automobilisten hebben maar één sleutel. Wilt u weten wat een reservesleutel voor uw auto kost? Antwoord op deze e-mail met uw kenteken, dan sturen wij u een prijs.

Heeft u al een reservesleutel? Dan hoeft u niets te doen.

Met vriendelijke groet,
${SITE_CONFIG.name}

${footer(orderReason(o), unsubscribeUrl)}`,
      html: renderEmail({
        preheader: 'Veel automobilisten hebben maar één sleutel.',
        title: 'Heeft u al een reservesleutel?',
        campaign: 'spare_key',
        greeting: greeting(o.name),
        paragraphs: [`Vorige maand kocht u bij ons: ${product}. Wij hopen dat alles naar wens werkt.`, 'Veel automobilisten hebben maar één sleutel. Wilt u weten wat een reservesleutel voor uw auto kost? Antwoord op deze e-mail met uw kenteken, dan sturen wij u een prijs.'],
        cta: { label: 'Prijs aanvragen', url: `mailto:${SITE_CONFIG.email}?subject=${encodeURIComponent(`Reservesleutel — bestelling ${o.order_number}`)}` },
        after: ['Heeft u al een reservesleutel? Dan hoeft u niets te doen.'],
        reason: orderReason(o), unsubscribeUrl,
      }),
    };
  },
  battery(o: OrderRow, product: string, unsubscribeUrl: string) {
    return {
      subject: 'Tip: de batterij van uw autosleutel',
      text: `${greeting(o.name)}

Bijna een jaar geleden kocht u bij ons: ${product}. Een korte tip: werkt de afstandsbediening minder goed, of moet u dichter bij de auto staan, laat dan de batterij controleren.

Weet u niet welke batterij in uw sleutel past? Antwoord op deze e-mail met het merk en model van uw auto, dan zoeken wij het voor u op.

Met vriendelijke groet,
${SITE_CONFIG.name}

${footer(orderReason(o), unsubscribeUrl)}`,
      html: renderEmail({
        preheader: 'Werkt de afstandsbediening minder goed? Vaak is het de batterij.',
        title: 'Tip: de batterij van uw autosleutel',
        campaign: 'battery',
        greeting: greeting(o.name),
        paragraphs: [`Bijna een jaar geleden kocht u bij ons: ${product}. Een korte tip: werkt de afstandsbediening minder goed, of moet u dichter bij de auto staan, laat dan de batterij controleren.`, 'Weet u niet welke batterij in uw sleutel past? Antwoord op deze e-mail met het merk en model van uw auto, dan zoeken wij het voor u op.'],
        reason: orderReason(o), unsubscribeUrl,
      }),
    };
  },
  lead_followup(l: LeadRow, unsubscribeUrl: string) {
    const car = [l.brand, l.model].filter((s) => s && s.trim() && s !== 'Webshop').join(' ').trim();
    return {
      subject: car ? `Uw vraag over de sleutel van uw ${car}` : 'Uw vraag over uw autosleutel',
      text: `${greeting(l.name)}

U vroeg ons onlangs om een prijs voor de sleutel van ${car ? `uw ${car}` : 'uw auto'}. Heeft u nog een vraag, bijvoorbeeld over wat er bij de prijs inbegrepen is? Antwoord gerust op deze e-mail of bel ons op ${SITE_CONFIG.phone}.

Is het al geregeld? Dan hoeft u niets te doen.

Met vriendelijke groet,
${SITE_CONFIG.name}

${footer(leadReason, unsubscribeUrl)}`,
      html: renderEmail({
        preheader: 'Nog een vraag over de prijs of wat erbij inbegrepen is?',
        title: car ? `Uw vraag over de sleutel van uw ${car}` : 'Uw vraag over uw autosleutel',
        campaign: 'lead_followup',
        greeting: greeting(l.name),
        paragraphs: [`U vroeg ons onlangs om een prijs voor de sleutel van ${car ? `uw ${car}` : 'uw auto'}. Heeft u nog een vraag, bijvoorbeeld over wat er bij de prijs inbegrepen is? Antwoord gerust op deze e-mail of bel ons op ${SITE_CONFIG.phone}.`],
        after: ['Is het al geregeld? Dan hoeft u niets te doen.'],
        reason: leadReason, unsubscribeUrl,
      }),
    };
  },
};

/* ── the planner ─────────────────────────────────────────────────────────── */

interface Candidate {
  flow: FlowId;
  ref: Ref;
  email: string;
  dueAt: number;
  /** A stop condition that applies regardless of timing, or null. */
  stop: string | null;
  /** Help the customer needs now; it neither waits for the 14-day gap nor starts one. */
  ignoresGap?: boolean;
  build: (unsubscribeUrl: string) => { subject: string; text: string; html?: string } | string;
}

function orderCandidates(s: Snapshot, o: OrderRow, opts: PlanOptions): Candidate[] {
  const email = normalEmail(o.email ?? '');
  const ref: Ref = { kind: 'o', id: o.id };
  const out: Candidate[] = [];
  const lines = linesOf(o);
  const cats = lines.map((l) => (l.slug ? opts.categoryOf(l.slug) : null));
  const keyLine = lines.find((_, i) => KEY_CATEGORIES.includes(cats[i] ?? ''));
  const housingLine = lines.find((_, i) => HOUSING_CATEGORIES.includes(cats[i] ?? ''));

  // Stops shared by every order flow.
  const base =
    o.consent_marketing !== true ? 'no_consent'
    : !PAID.includes(o.status) ? `order_${o.status}`
    : o.return_requested_at || o.refunded_at ? 'return_or_refund'
    : null;

  const later = s.orders.some(
    (x) => x.id !== o.id && normalEmail(x.email ?? '') === email && PAID.includes(x.status) && time(x.created_at) > time(o.created_at)
  );

  /*
   * (0) unfinished checkout: the order row exists (so does the consent), the
   * payment never came. Mollie's own statuses collapse to pending/cancelled
   * here; both mean "not paid". Paid later under another order number, or
   * paid after all (the status moved), and nothing is sent.
   */
  if (o.consent_marketing === true && !PAID.includes(o.status)) {
    out.push({
      flow: 'abandoned_checkout', ref, email, dueAt: time(o.created_at) + TIMING.abandonedAfterHours * 60 * 60 * 1000,
      stop: o.status === 'refunded' ? 'return_or_refund' : later ? 'bought_again' : lines.length === 0 ? 'no_lines' : null,
      build: (u) => {
        const url = opts.resumeUrl?.(o.id);
        return url ? MAILS.abandoned_checkout(o, url, u) : 'no_resume_link';
      },
    });
  }

  // (a) review request: any paid order that has been shipped.
  const reviewDue =
    Number.isFinite(time(o.delivered_at)) ? time(o.delivered_at) + TIMING.reviewAfterDelivery * DAY
    : Number.isFinite(time(o.shipped_at)) ? time(o.shipped_at) + TIMING.reviewAfterShipping * DAY
    : NaN;
  if (Number.isFinite(reviewDue)) {
    out.push({
      flow: 'review_request', ref, email, dueAt: reviewDue,
      stop: base ?? (s.reviewedOrderIds.includes(o.id) ? 'already_reviewed' : null),
      build: (u) => {
        const url = opts.reviewUrl(o.id);
        return url ? MAILS.review_request(o, url, u) : 'no_review_link';
      },
    });
  }

  const arrived = arrivedAt(o);
  // (a0) help with the key, 3 days after arrival, when we did no service on it.
  // Only a line that says product_only: every checkout order does; a legacy row without the field gets nothing.
  const helpLine = [keyLine, housingLine].find((l) => l?.service === 'product_only');
  if (helpLine && Number.isFinite(arrived)) {
    const siteUrl = (opts.siteUrl ?? SITE_CONFIG.domain).replace(/\/+$/, '');
    const kind = helpLine === keyLine ? 'key' : 'housing';
    out.push({
      flow: 'program_help', ref, email, dueAt: arrived + TIMING.programHelpAfter * DAY, ignoresGap: true,
      stop: base ?? (lines.some((l) => l.service && l.service !== 'product_only') ? 'has_service' : null),
      build: (u) => MAILS.program_help(o, kind, helpLine.title.slice(0, 90), `${siteUrl}/advies/${kind === 'key' ? 'autosleutel-inleren-programmeren' : 'sleutelbehuizing-vervangen'}`, u),
    });
  }
  // (b1) spare-key reminder: bought a car key.
  if (keyLine && Number.isFinite(arrived)) {
    out.push({
      flow: 'spare_key', ref, email, dueAt: arrived + TIMING.spareKeyAfter * DAY,
      stop: base ?? (later ? 'bought_again' : null),
      build: (u) => MAILS.spare_key(o, keyLine.title.slice(0, 90), u),
    });
  }
  // (b2) battery tip: bought a housing (the old electronics, and usually the old battery, go into it).
  if (housingLine && Number.isFinite(arrived)) {
    out.push({
      flow: 'battery', ref, email, dueAt: arrived + TIMING.batteryAfter * DAY,
      stop: base ?? (later ? 'bought_again' : null),
      build: (u) => MAILS.battery(o, housingLine.title.slice(0, 90), u),
    });
  }
  return out;
}

function leadCandidate(s: Snapshot, l: LeadRow, opts: PlanOptions): Candidate | null {
  const email = normalEmail(l.email ?? '');
  if (!email) return null;
  const boughtInShop = s.orders.some(
    (o) => normalEmail(o.email ?? '') === email && PAID.includes(o.status) && time(o.created_at) > time(l.created_at)
  );
  // This contact asked for a discount code, not for a price: "uw vraag over de prijs" would be nonsense.
  if (l.source === COUPON_SOURCE) {
    const code = opts.couponCode?.(email) ?? null;
    return {
      flow: 'coupon_reminder',
      ref: { kind: 'l', id: l.id },
      email,
      dueAt: time(l.consent_at ?? l.created_at) + TIMING.couponAfter * DAY,
      stop: l.consent_marketing !== true ? 'no_consent' : boughtInShop ? 'bought_again' : !code ? 'no_coupon_code' : null,
      build: (u) => couponMail(code!, u, { campaign: 'coupon_reminder' }),
    };
  }
  return {
    flow: 'lead_followup',
    ref: { kind: 'l', id: l.id },
    email,
    dueAt: time(l.created_at) + TIMING.leadAfter * DAY,
    stop:
      l.consent_marketing !== true ? 'no_consent'
      : l.retracted_at ? 'lead_retracted'
      : l.status === 'sold' ? 'bought_again'
      : !LEAD_OPEN.includes(l.status ?? 'new') ? `lead_${l.status}`
      : boughtInShop ? 'bought_again'
      : null,
    build: (u) => MAILS.lead_followup(l, u),
  };
}

export function planMarketing(s: Snapshot, opts: PlanOptions): Decision[] {
  const now = s.now.getTime();
  const siteUrl = (opts.siteUrl ?? SITE_CONFIG.domain).replace(/\/+$/, '');
  const cap = opts.dailyCap ?? DAILY_CAP;

  /*
   * Suppression is by address, whatever record it came from. There is no
   * "resubscribe by placing an order": anyone can type anyone's address into
   * a checkout, so lifting a suppression is left to the office, by hand.
   */
  const suppressed = new Map<string, SuppressionReason>();
  for (const x of s.suppressions) suppressed.set(normalEmail(x.email), x.reason);

  const sentKey = new Set(s.sends.map((x) => `${x.flow}|${x.ref}`));
  const lastSent = new Map<string, number>();
  for (const x of s.sends) {
    const e = normalEmail(x.email);
    lastSent.set(e, Math.max(lastSent.get(e) ?? 0, time(x.sent_at)));
  }
  const startOfDay = new Date(s.now); startOfDay.setHours(0, 0, 0, 0);
  let sentToday = s.sends.filter((x) => time(x.sent_at) >= startOfDay.getTime()).length;

  const candidates: Candidate[] = [
    ...s.orders.flatMap((o) => orderCandidates(s, o, opts)),
    ...s.leads.map((l) => leadCandidate(s, l, opts)).filter((c): c is Candidate => c !== null),
  ];
  // Fixed order: flow priority, then oldest due first. The cap and the 14-day gap then pick deterministically.
  candidates.sort((a, b) => FLOW_IDS.indexOf(a.flow) - FLOW_IDS.indexOf(b.flow) || a.dueAt - b.dueAt);

  const out: Decision[] = [];
  for (const c of candidates) {
    const ref = formatRef(c.ref);
    const d = (status: Decision['status'], reason: string, mail?: Mail) => out.push({ flow: c.flow, ref, email: c.email, status, reason, mail });

    if (sentKey.has(`${c.flow}|${ref}`)) { d('later', 'already_sent'); continue; }
    if (now < c.dueAt) { d('later', `due_${new Date(c.dueAt).toISOString().slice(0, 10)}`); continue; }
    if (now > c.dueAt + TIMING.window[c.flow] * DAY) { d('later', 'window_passed'); continue; }

    if (!c.email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email)) { d('skip', 'no_valid_email'); continue; }
    const sup = suppressed.get(c.email);
    if (sup) { d('skip', sup); continue; }
    if (c.stop) { d('skip', c.stop); continue; }
    if (!c.ignoresGap && now - (lastSent.get(c.email) ?? 0) < TIMING.minGapDays * DAY) { d('skip', 'mailed_recently'); continue; }
    if (sentToday >= cap) { d('skip', 'daily_cap'); continue; }

    const token = unsubscribeToken(opts.linkSecret, c.ref, c.email);
    if (!token) { d('skip', 'no_unsubscribe_link'); continue; }
    const unsubscribeUrl = `${siteUrl}/afmelden/${ref}/${token}`;
    const built = c.build(unsubscribeUrl);
    if (typeof built === 'string') { d('skip', built); continue; }

    d('send', 'due', { to: c.email, subject: built.subject, text: built.text, html: built.html, unsubscribeUrl });
    if (!c.ignoresGap) lastSent.set(c.email, now);
    sentToday += 1;
  }
  return out;
}

/* ── the switch ──────────────────────────────────────────────────────────── */

/**
 * Two keys, both off by default: MARKETING_MAIL_ENABLED=true, and the flows by
 * name in MARKETING_FLOWS (e.g. "review_request,spare_key"). Anything else —
 * unset, "1", "yes", a typo — is off.
 */
export function enabledFlows(env: Record<string, string | undefined>): FlowId[] {
  if (env.MARKETING_MAIL_ENABLED !== 'true') return [];
  const asked = (env.MARKETING_FLOWS ?? '').split(',').map((s) => s.trim());
  return FLOW_IDS.filter((f) => asked.includes(f));
}
