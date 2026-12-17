import type { Metadata } from 'next';
import Link from 'next/link';
import InfoPage, { infoStyles as s } from '@/components/webshop/InfoPage';
import { SITE_CONFIG, WHATSAPP_URL } from '@/config/site.config';
import TradeApply from '@/components/webshop/TradeApply';
import { TRADE_FROM, TRADE_PERCENT } from '@/lib/trade';

export const metadata: Metadata = {
  title: 'Zakelijk bestellen voor garages en sleutelmakers',
  description: `Garage, sleutelmaker of autobedrijf? Met een zakelijk account krijgt u tot ${TRADE_PERCENT}% korting vanaf €${TRADE_FROM} per bestelling, met factuur op bedrijfsnaam.`,
  alternates: { canonical: `${SITE_CONFIG.domain}/zakelijk-bestellen` },
};

/*
 * Only what the office actually offers (agreed 22-10-2026): a quote for
 * volume, articles outside the shop, one contact person, and an invoice in
 * the company's name. Since 17-12-2026 also a fixed trade discount for an
 * approved account (src/lib/trade.ts). No pay-later.
 */
export default function BusinessPage() {
  return (
    <InfoPage crumb="Zakelijk bestellen" title="Zakelijk bestellen" lead="Voor garages, sleutelmakers, autobedrijven en leasemaatschappijen die regelmatig sleutels, behuizingen of onderdelen nodig hebben.">
      <h2>Wat u krijgt als zakelijke klant</h2>
      <ul>
        <li><strong>Tot {TRADE_PERCENT}% korting:</strong> met een goedgekeurd account, vanaf €{TRADE_FROM} aan artikelen per bestelling (tegen uw vakhandelprijs, incl. btw). Op enkele artikelen is de korting lager; u ziet uw prijs per artikel.</li>
        <li><strong>Vaste contactpersoon:</strong> één aanspreekpunt via WhatsApp, telefoon of e-mail.</li>
        <li><strong>Prijs op aanvraag:</strong> bestelt u grote aantallen? Vraag een offerte; wij maken een prijs op maat.</li>
        <li><strong>Artikelen buiten ons assortiment:</strong> staat een sleutel, printplaat of gereedschap niet in de webshop? Wij vragen het na bij onze leveranciers.</li>
        <li><strong>Factuur op bedrijfsnaam:</strong> met uw bedrijfsnaam, KvK-nummer en desgewenst uw eigen referentie, voor uw administratie.</li>
      </ul>
      <h2>Zo werkt het</h2>
      <ol className={s.steps}>
        <li><b>Vraag hieronder uw account aan</b>Met uw bedrijfsnaam en KvK- of ondernemingsnummer.</li>
        <li><b>Wij controleren uw gegevens</b>Na goedkeuring krijgt u uw persoonlijke code per e-mail.</li>
        <li><b>Inloggen en bestellen</b><Link href="/account">Log in</Link> met uw e-mailadres en code. Vanaf €{TRADE_FROM} staan de vakhandelprijzen in uw winkelmand. Een lijst sturen per e-mail of WhatsApp kan ook.</li>
      </ol>
      <TradeApply />
      <p className={s.tip}><strong>Vakhandel: </strong>programmeerapparatuur, frezen, sleutelmachines en werkplaatsbenodigdheden vindt u onder <Link href="/categorie/accessoires">Vakhandel</Link>.</p>
      <p>
        Liever eerst overleggen? Mail <a href={`mailto:${SITE_CONFIG.email}`}>{SITE_CONFIG.email}</a> of <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">stuur een WhatsApp</a>.
      </p>
    </InfoPage>
  );
}
