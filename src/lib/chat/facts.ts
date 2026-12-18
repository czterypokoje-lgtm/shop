import { SITE_CONFIG, WHATSAPP_URL } from '@/config/site.config';
import { SHIPPING_COST, FREE_SHIPPING_FROM, SHIPPING_COST_BE, FREE_SHIPPING_FROM_BE, formatPrice } from '@/lib/money';
import { SERVICE_SURCHARGE, SERVICE_LABEL, SERVICE_NEEDS, servicesFor, type ServiceOption } from '@/lib/services';
import { CORE_PROVINCES, BY_APPOINTMENT_TEXT } from '@/lib/serviceArea';

/*
 * Facts the chat agent may state. Every value comes from a constant in this
 * repo (money.ts, services.ts, serviceArea.ts, site.config.ts) or from text
 * that is already published on the shop (verzending-en-retour, shopFaq).
 * Nothing here is "from memory". Facts the knowledge base marks UNKNOWN or
 * CONTRADICTED (docs: claw-server/docs/marketing/10_agent_knowledge_base.md)
 * are deliberately absent: the agent hands those over to a person instead.
 */

/**
 * What each category of article is, what it is not, and what still has to be
 * done to it. `note` is the sentence the product page shows (CATEGORY_NOTE in
 * ProductBuyBox.tsx, a client component that cannot be imported here, so the
 * text is kept in step by scripts/check-chat-agent.mts, which fails when the
 * two drift apart). `mustCut` / `mustProgram` are true only when that note says
 * so, and null when the page does not say: the agent then says "ask us".
 */
export interface CategoryInfo {
  note: string;
  includes: string[];
  notIncluded: string[];
  mustCut: boolean | null;
  mustProgram: boolean | null;
}

export const CATEGORY_INFO: Record<string, CategoryInfo> = {
  behuizingen: {
    note:
      'Dit is alleen een sleutelbehuizing en bevat geen interne elektronica, transponder of ' +
      'batterij. Zet de elektronica uit uw huidige afstandsbediening over in deze nieuwe ' +
      'behuizing voor een snelle reparatie.',
    includes: ['sleutelbehuizing (het omhulsel)'],
    notIncluded: ['elektronica', 'transponder', 'batterij'],
    mustCut: null,
    mustProgram: null,
  },
  printplaten: {
    note:
      'Dit is alleen de printplaat (PCB). Behuizing en sleutelbaard zitten er niet bij; de ' +
      'plaat moet na montage op uw auto worden ingeleerd.',
    includes: ['printplaat (PCB)'],
    notIncluded: ['behuizing', 'sleutelbaard'],
    mustCut: null,
    mustProgram: true,
  },
  sleutelbaarden: {
    note:
      'Dit is een ongefreesde sleutelbaard. Hij moet op uw slot worden gefreesd voordat ' +
      'hij past.',
    includes: ['ongefreesde sleutelbaard'],
    notIncluded: ['elektronica', 'behuizing'],
    mustCut: true,
    mustProgram: null,
  },
  transponders: {
    note:
      'Dit is een losse transponderchip zonder behuizing of afstandsbediening. De chip moet ' +
      'op uw auto worden ingeleerd.',
    includes: ['losse transponderchip'],
    notIncluded: ['behuizing', 'afstandsbediening'],
    mustCut: null,
    mustProgram: true,
  },
  noodsleutels: {
    note:
      'Dit is een noodsleutel zonder elektronica: hij opent het portier, maar start de auto ' +
      'niet.',
    includes: ['noodsleutel'],
    notIncluded: ['elektronica (start de auto niet)'],
    mustCut: null,
    mustProgram: null,
  },
  afstandsbedieningen: {
    note:
      'Complete sleutel inclusief behuizing, elektronica en transponder. De sleutelbaard ' +
      'wordt op uw slot gefreesd en de sleutel wordt op uw auto ingeleerd.',
    includes: ['behuizing', 'elektronica', 'transponder'],
    notIncluded: ['gefreesde sleutelbaard', 'koppeling aan uw auto (inleren)'],
    mustCut: true,
    mustProgram: true,
  },
  'smart-keys': {
    note:
      'Complete smart key inclusief elektronica en transponder. Moet op uw auto worden ' +
      'ingeleerd voordat hij werkt.',
    includes: ['elektronica', 'transponder'],
    notIncluded: ['koppeling aan uw auto (inleren)'],
    mustCut: null,
    mustProgram: true,
  },
  'universal-remotes': {
    note:
      'Universele sleutel: hij wordt met een programmeertool (KeyDIY, Xhorse, Autel of IEA) ' +
      'op het gewenste voertuig gezet.',
    includes: ['universele sleutel'],
    notIncluded: ['instelling op uw voertuig (programmeertool nodig)'],
    mustCut: null,
    mustProgram: true,
  },
};

export interface AddOn {
  option: ServiceOption;
  label: string;
  priceEur: number;
  price: string;
  /** Per key, or once per order line (a technician visit covers all keys on the line). */
  per: 'key' | 'order_line';
  needsKenteken: boolean;
  needsOldKey: boolean;
}

/** The services a category can be bought with, with their prices. Product-only is not an add-on. */
export function addOnsFor(category: string | null | undefined): AddOn[] {
  return servicesFor(category)
    .filter((o) => o !== 'product_only')
    .map((o) => ({
      option: o,
      label: SERVICE_LABEL[o],
      priceEur: SERVICE_SURCHARGE[o],
      price: formatPrice(SERVICE_SURCHARGE[o]),
      per: o === 'mobile_tech' ? 'order_line' : 'key',
      needsKenteken: SERVICE_NEEDS[o].kenteken,
      needsOldKey: SERVICE_NEEDS[o].oldKey,
    }));
}

export const SHOP_FACT_TOPICS = ['shipping', 'returns', 'payment', 'transfer_service', 'warranty', 'documents', 'company'] as const;
export type ShopFactTopic = (typeof SHOP_FACT_TOPICS)[number];

/** Methods named on /betaalmethoden and in the shop FAQ. Klarna is not offered. */
export const PAYMENT_METHOD_NAMES = ['iDEAL', 'Bancontact', 'creditcard', 'PayPal'];

export const DELIVERY_DAYS_TEXT = '2 tot 3 werkdagen';

export function shopFacts(topic?: ShopFactTopic) {
  const all = {
    shipping: {
      country: `Nederland en België. België: ${formatPrice(SHIPPING_COST_BE)}, gratis vanaf ${formatPrice(FREE_SHIPPING_FROM_BE)}. De bedragen hieronder gelden voor Nederland. Monteur alleen in Nederland.`,
      costEur: SHIPPING_COST,
      cost: formatPrice(SHIPPING_COST),
      freeFromEur: FREE_SHIPPING_FROM,
      freeFrom: formatPrice(FREE_SHIPPING_FROM),
      delivery: DELIVERY_DAYS_TEXT,
      stockNote: 'Is een artikel bij de leverancier niet op voorraad, dan laten wij dat dezelfde werkdag weten.',
      trackAndTrace: 'NIET beloven. Zeg niet dat de zending te volgen is en verzin geen volglink.',
      pickup: 'Onbekend: afhalen staat nergens in de shop. Zeg niet dat het kan of niet kan, verwijs naar een medewerker.',
    },
    returns: {
      days: 14,
      rule: '14 dagen bedenktijd na ontvangst, zolang de sleutel ongebruikt is. Uit de verpakking halen en bekijken mag.',
      noRefund:
        'Geen geld terug bij: ingeleerd of geprobeerd in te leren, baard gefreesd of ingekort, behuizing geopend of elektronica overgezet, en alles wat wij op uw verzoek frezen of inleren (op maat gemaakt).',
      business: 'Zakelijke klanten hebben geen wettelijke bedenktijd.',
      costs: 'Onbekend of de verzendkosten van een retour worden vergoed: verwijs naar een medewerker.',
      complaint: 'Klacht of vraag: wij reageren binnen twee werkdagen.',
      saySoBeforeSelling: 'Noem dit voordat de klant frezen, overzetten of monteur kiest.',
    },
    payment: {
      methods: PAYMENT_METHOD_NAMES,
      company: 'Bestellen als bedrijf kan: vink bij het afrekenen "Ik bestel als bedrijf" aan en vul bedrijfsnaam en KvK-nummer in (btw-nummer en eigen referentie mogen). De factuur komt op bedrijfsnaam.',
      provider: 'Mollie',
      notOffered: 'Klarna',
      vat: 'Alle prijzen in de webshop zijn inclusief 21% btw.',
      chat: 'Nooit kaartgegevens, IBAN of pincode in de chat. Betalen kan alleen bij het afrekenen in de webshop.',
    },
    transfer_service: {
      label: SERVICE_LABEL.send_in,
      priceEur: SERVICE_SURCHARGE.send_in,
      price: formatPrice(SERVICE_SURCHARGE.send_in),
      per: 'sleutel',
      how:
        'U stuurt uw oude sleutel op; wij zetten de elektronica (printplaat en transponder) over in de nieuwe behuizing en sturen hem terug. Na de bestelling krijgt u het adres. Wij vragen bij het afrekenen uw kenteken.',
      postage: 'De verzendkosten voor het opsturen van uw oude sleutel betaalt de klant zelf.',
      returnTime: 'Wij sturen de sleutel binnen twee werkdagen na ontvangst terug.',
      trackAndTrace: 'Geen track and trace beloven.',
      afterwards: 'Een sleutel waarin elektronica is overgezet kan niet retour.',
      cutting: `${SERVICE_LABEL.cut_only}: ${formatPrice(SERVICE_SURCHARGE.cut_only)}; samen met overzetten ${formatPrice(SERVICE_SURCHARGE.cut_and_send)}.`,
      repair: `${SERVICE_LABEL.repair}, alleen bij een behuizing: ${formatPrice(SERVICE_SURCHARGE.repair)} (met frezen op sleutelcode ${formatPrice(SERVICE_SURCHARGE.repair_and_cut)}), bovenop de behuizing. Overzetten zit erin. Alleen losse of kapotte knoppen; reageert de sleutel niet of is er waterschade, dan eerst een foto via WhatsApp. Bestellen via /reparatie of op de productpagina.`,
      technician: `${SERVICE_LABEL.mobile_tech}: ${formatPrice(SERVICE_SURCHARGE.mobile_tech)} bovenop het onderdeel, één keer per bestelregel. Standaard in ${CORE_PROVINCES}. ${BY_APPOINTMENT_TEXT} Dit is NIET de prijs van een klus op locatie zonder bestelling: die prijs noemt een medewerker.`,
    },
    warranty: {
      months: 12,
      scope: 'Op elektronica (sleutel, printplaat, transponder) bij een gebrek in het product: kosteloos vervangen. Wettelijke rechten blijven daarnaast gelden.',
      excluded: 'Niet onder garantie: batterijen, schade door vallen of vocht, onjuist door een derde geprogrammeerd, gefreesde baarden waarvan de maat door de klant is opgegeven.',
      parts: 'Onze onderdelen zijn aftermarket: gelijkwaardig, geen originele dealeronderdelen en zonder automerk-embleem.',
      onSite: 'Garantie op werk van een monteur op locatie: onbekend, verwijs naar een medewerker.',
    },
    documents: {
      rule: 'Zonder eigendomsbewijs frezen of programmeren wij niet. Bij het afrekenen vragen wij het kenteken.',
      note: 'Of de klant de eigenaar is kan de chat niet controleren: twijfel of een andermans auto is een overdracht aan een medewerker.',
    },
    company: {
      name: SITE_CONFIG.name,
      operator: `${SITE_CONFIG.fullName}, KvK ${SITE_CONFIG.kvk}`,
      phone: SITE_CONFIG.phone,
      email: SITE_CONFIG.email,
      whatsapp: WHATSAPP_URL,
      hours: SITE_CONFIG.hoursShort,
      address: `${SITE_CONFIG.address.street}, ${SITE_CONFIG.address.postal} ${SITE_CONFIG.address.city}`,
      addressNote: 'Postadres en retouradres, geen winkel: er is geen afhaalpunt of balie.',
      vatNumber: 'Niet noemen.',
    },
  };
  return topic ? { topic, data: all[topic] } : { topic: 'all', data: all };
}

export type HandoverReason =
  | 'onsite_job'
  | 'onsite_price'
  | 'order_problem'
  | 'complaint'
  | 'unknown_topic'
  | 'human_requested'
  | 'emergency';

export const HANDOVER_REASONS: HandoverReason[] = [
  'onsite_job',
  'onsite_price',
  'order_problem',
  'complaint',
  'unknown_topic',
  'human_requested',
  'emergency',
];

export function handover(reason: HandoverReason) {
  const emergency = reason === 'emergency';
  return {
    reason,
    whatsapp: WHATSAPP_URL,
    phone: SITE_CONFIG.phone,
    phoneTel: SITE_CONFIG.phoneTel,
    hours: SITE_CONFIG.hoursShort,
    say: emergency
      ? `Bel direct ${SITE_CONFIG.phone}. Bij direct gevaar: 112.`
      : `Een collega helpt u verder via WhatsApp (${WHATSAPP_URL}) of telefoon ${SITE_CONFIG.phone}.`,
    rule: 'Noem geen prijs, tijd of toezegging voor dit onderwerp.',
  };
}
