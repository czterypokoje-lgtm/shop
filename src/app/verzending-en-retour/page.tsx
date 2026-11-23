import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_CONFIG } from '@/config/site.config';
import { SHIPPING_COST, FREE_SHIPPING_FROM, formatPrice } from '@/lib/catalog';
import { SERVICE_SURCHARGE } from '@/lib/services';
import VideoShelf from '@/components/webshop/ExplainerVideo';

/**
 * Shipping, returns and warranty.
 *
 * A Dutch webshop must state these before the order is placed — BW 6:230m
 * lists them among the information a consumer has to be given, and if the
 * right of withdrawal is not explained the fourteen days become twelve months
 * (BW 6:230o lid 2). The shop had none of it: no delivery times, no returns
 * address, no withdrawal form, and the checkout was already asking for money.
 *
 * The numbers come from the same constants the basket and the checkout charge,
 * so this page cannot drift away from what a customer actually pays.
 */

export const metadata: Metadata = {
  title: { absolute: 'Verzending, retour en garantie | Autosleutel24' },
  description:
    'Verzendkosten, levertijd, retourneren binnen 14 dagen en garantie op autosleutels en onderdelen van Autosleutel24.',
  alternates: { canonical: `${SITE_CONFIG.domain}/verzending-en-retour` },
};

const h2: React.CSSProperties = {
  fontSize: '1.35rem',
  fontWeight: 800,
  color: '#0f172a',
  margin: '2.5rem 0 0.75rem',
};

const p: React.CSSProperties = { color: '#334155', lineHeight: 1.7, margin: '0 0 1rem' };

export default function ShippingReturnsPage() {
  return (
    <main style={{ background: '#fff' }}>
      <section style={{ background: 'linear-gradient(135deg, #070e1a 0%, #0a1628 100%)', padding: '4rem 1.5rem', textAlign: 'center' }}>
        <h1 style={{ color: '#fff', margin: 0, fontSize: 'clamp(1.6rem, 5vw, 2.4rem)' }}>
          Verzending, retour en garantie
        </h1>
        <p style={{ color: 'rgba(255,255,255,0.75)', maxWidth: 620, margin: '1rem auto 0', lineHeight: 1.6 }}>
          Wat u kunt verwachten als u bij ons bestelt — en wat u kunt doen als het
          onderdeel toch niet past.
        </p>
      </section>

      <div style={{ maxWidth: 760, margin: '0 auto', padding: '2.5rem 1.25rem 5rem' }}>
        <VideoShelf first="levertijd" style={{ margin: '0 0 1rem' }} />
        <h2 style={{ ...h2, marginTop: 0 }}>Verzendkosten en levertijd</h2>
        <ul style={{ ...p, paddingLeft: '1.2rem' }}>
          <li>
            Verzending binnen Nederland: <strong>{formatPrice(SHIPPING_COST)}</strong> per bestelling.
          </li>
          <li>
            Gratis verzending vanaf <strong>{formatPrice(FREE_SHIPPING_FROM)}</strong>.
          </li>
          <li>
            Levertijd: <strong>3 tot 5 werkdagen</strong>. Onze onderdelen komen van onze
            leverancier in Duitsland; is een artikel daar niet op voorraad, dan laten wij
            u dat dezelfde werkdag weten.
          </li>
          <li>Wij verzenden op dit moment alleen binnen Nederland. België volgt binnenkort.</li>
        </ul>

        <h2 style={h2}>Monteur aan huis</h2>
        <p style={p}>
          Kiest u bij een product voor een monteurbezoek, dan komt onze monteur naar uw auto,
          freest de sleutel op uw slot en leert hem in op uw auto. Dat kost{' '}
          <strong>{formatPrice(SERVICE_SURCHARGE.mobile_tech)}</strong> bovenop de prijs van het
          onderdeel, ongeacht hoeveel sleutels in dezelfde afspraak worden gedaan. Wij vragen
          daarbij om uw kenteken, omdat de juiste uitvoering daarvan afhangt.
        </p>
        <p style={p}>
          Opsturen kan ook: u stuurt uw oude sleutel naar ons toe, wij zetten de elektronica
          over of freesen de baard, en sturen hem terug voor{' '}
          <strong>{formatPrice(SERVICE_SURCHARGE.send_in)}</strong>. De verzendkosten voor het opsturen van uw oude sleutel betaalt u zelf.
        </p>

        <h2 id="retour" style={{ ...h2, scrollMarginTop: 100 }}>Retourneren — 14 dagen bedenktijd</h2>
        {/* The withdrawal function (BW 6:230oa): prominent here, and in the footer on every page. */}
        <div
          style={{
            display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '.75rem 1.25rem',
            border: '2px solid var(--shop-accent)', borderRadius: 10, padding: '1rem 1.15rem', margin: '0 0 1.25rem',
          }}
        >
          <p style={{ ...p, margin: 0, flex: '1 1 260px' }}>
            <strong>Bestelling herroepen?</strong> Dat kan online, zonder account en zonder opgaaf van reden.
            U krijgt direct een ontvangstbevestiging per e-mail.
          </p>
          <Link
            href="/herroepen"
            style={{
              display: 'inline-flex', alignItems: 'center', minHeight: 48, padding: '0 1.3rem', borderRadius: 8,
              background: 'var(--shop-accent)', color: '#fff', fontWeight: 700, textDecoration: 'none',
            }}
          >
            Overeenkomst hier herroepen
          </Link>
        </div>
        <p style={p}>
          U mag uw bestelling binnen <strong>14 dagen</strong> na ontvangst zonder opgaaf van
          reden retourneren. Uitpakken en bekijken mag. Een autosleutel die is gefreesd, ingeleerd of
          uit elkaar gehaald, kunnen wij niet opnieuw verkopen: terugsturen mag dan nog steeds, maar wij
          mogen de waardevermindering inhouden. Daarom:
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '.75rem', margin: '0 0 1.25rem' }}>
          <div style={{ border: '1px solid #bbf7d0', background: '#f0fdf4', borderRadius: 10, padding: '1rem 1.1rem' }}>
            <strong style={{ color: '#166534' }}>✓ Wel retour, geld terug</strong>
            <ul style={{ ...p, margin: '.5rem 0 0', paddingLeft: '1.1rem' }}>
              <li>Uit de verpakking gehaald en bekeken, zoals in een winkel</li>
              <li>Vergeleken met uw oude sleutel</li>
              <li>Compleet en in de originele verpakking</li>
            </ul>
          </div>
          <div style={{ border: '1px solid #fecaca', background: '#fef2f2', borderRadius: 10, padding: '1rem 1.1rem' }}>
            <strong style={{ color: '#991b1b' }}>✗ Waardevermindering, vaak geen geld terug</strong>
            <ul style={{ ...p, margin: '.5rem 0 0', paddingLeft: '1.1rem' }}>
              <li>Ingeleerd of geprobeerd in te leren, door u of een ander</li>
              <li>Baard gefreesd of ingekort</li>
              <li>Behuizing geopend, elektronica overgezet of ingebouwd</li>
              <li>Door ons gefreesd of ingeleerd op uw verzoek (op maat gemaakt)</li>
            </ul>
          </div>
        </div>
        <ul style={{ ...p, paddingLeft: '1.2rem' }}>
          <li>
            <strong>Gebruikt:</strong> een sleutel die is ingeleerd (of waarmee dat is geprobeerd),
            gefreesd, geopend of waarin elektronica is overgezet, is daarna niet meer te verkopen. U
            mag hem terugsturen, maar de waardevermindering is dan de volledige prijs en u krijgt
            niets terug (BW 6:230s lid 3).
          </li>
          <li>
            <strong>Op maat gemaakt:</strong> heeft u ons gevraagd de sleutel te frezen op uw
            sleutelcode of in te leren op uw auto (frezen, opsturen of monteur aan huis), dan geldt
            de bedenktijd daarvoor niet (BW 6:230p onder c). Dat ziet u ook vóór het bestellen.
          </li>
          <li>
            <strong>Beschadigde of onvolledige retour:</strong> ontbreekt de verpakking of een
            onderdeel, of is het artikel beschadigd, dan trekken wij de waardevermindering af van
            het terug te betalen bedrag.
          </li>
          <li>
            <strong>Zakelijke klanten:</strong> de bedenktijd geldt alleen voor consumenten. Voor
            bestellingen door een bedrijf (garage, sleutelmaker, autobedrijf) is herroeping
            uitgesloten.
          </li>
        </ul>
        <h3 style={{ ...h2, fontSize: '1.1rem', margin: '1.5rem 0 .5rem' }}>Zo retourneert u</h3>
        <ol style={{ ...p, paddingLeft: '1.2rem' }}>
          <li>
            Meld de retour binnen 14 dagen na ontvangst via het{' '}
            <Link href="/herroepen" style={{ color: 'var(--shop-accent)' }}>herroepingsformulier</Link>, via{' '}
            <a href={`mailto:${SITE_CONFIG.email}`} style={{ color: 'var(--shop-accent)' }}>{SITE_CONFIG.email}</a>{' '}
            of {SITE_CONFIG.phone}, met uw bestelnummer.
          </li>
          <li>
            Stuur het artikel binnen 14 dagen daarna terug naar:{' '}
            {SITE_CONFIG.address.street
              ? `${SITE_CONFIG.fullName}, ${SITE_CONFIG.address.street}, ${SITE_CONFIG.address.postal} ${SITE_CONFIG.address.city}`
              : 'het adres dat wij u sturen zodra u de retour meldt.'}{' '}
            De retourkosten zijn voor uw rekening; verstuur het bij voorkeur met track &amp; trace.
          </li>
          <li>
            Wij betalen binnen 14 dagen na uw melding terug, inclusief de standaard verzendkosten
            die u bij de bestelling betaalde. Wij mogen wachten met terugbetalen tot wij het
            artikel hebben ontvangen en gecontroleerd, of tot u heeft aangetoond dat u het heeft
            teruggestuurd (BW 6:230r lid 4).
          </li>
        </ol>
        <p style={p}>
          U kunt hiervoor het{' '}
          <a
            href="https://www.consuwijzer.nl/thema/modelformulier-voor-herroeping"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'var(--shop-accent)' }}
          >
            modelformulier voor herroeping
          </a>{' '}
          gebruiken, maar dat hoeft niet: een e-mail waarin u aangeeft de koop te ontbinden is
          genoeg.
        </p>

        <h2 style={h2}>Garantie</h2>
        <p style={p}>
          Op alle elektronica geven wij <strong>12 maanden garantie</strong>. Werkt een sleutel,
          printplaat of transponder binnen die periode niet meer door een gebrek in het product,
          dan vervangen wij hem kosteloos. Uw wettelijke rechten (conformiteit, BW 7:17) blijven
          daarnaast onverkort gelden — die vervallen niet na een jaar.
        </p>
        <p style={p}>
          Niet onder garantie vallen: batterijen, schade door vallen of vocht, sleutels die door
          een derde onjuist zijn geprogrammeerd, en gefreesde baarden waarvan de maat door de
          klant is opgegeven.
        </p>

        <h2 style={h2}>Onderdelen zijn aftermarket</h2>
        <p style={p}>
          Onze sleutels, behuizingen en printplaten zijn aftermarket onderdelen — kwalitatief
          gelijkwaardig, maar geen originele dealeronderdelen en zonder automerk-embleem. Dat
          staat ook zo bij elk product vermeld. Werkt u liever met een origineel dealeronderdeel,
          bel ons dan even: dat kunnen wij voor u bestellen.
        </p>

        <h2 style={h2}>Klacht of vraag</h2>
        <p style={p}>
          Bel {SITE_CONFIG.phone} of mail{' '}
          <a href={`mailto:${SITE_CONFIG.email}`} style={{ color: 'var(--shop-accent)' }}>{SITE_CONFIG.email}</a>.
          Wij reageren binnen twee werkdagen. Komen wij er samen niet uit, dan kunt u uw geschil voorleggen aan de bevoegde
          Nederlandse rechter.
        </p>

        <p style={{ ...p, marginTop: '2.5rem', fontSize: '.9rem', color: '#64748b' }}>
          Zie ook onze{' '}
          <Link href="/algemene-voorwaarden" style={{ color: 'var(--shop-accent)' }}>algemene voorwaarden</Link>{' '}
          en ons{' '}
          <Link href="/privacybeleid" style={{ color: 'var(--shop-accent)' }}>privacybeleid</Link>.
        </p>
      </div>
    </main>
  );
}
