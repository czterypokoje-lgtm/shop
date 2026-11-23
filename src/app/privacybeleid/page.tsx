import type { Metadata } from 'next';
import { SITE_CONFIG } from '@/config/site.config';

export const metadata: Metadata = {
  title: 'Privacybeleid',
  description: `Privacybeleid van ${SITE_CONFIG.fullName}. GDPR/AVG conform.`,
  alternates: { canonical: `${SITE_CONFIG.domain}/privacybeleid` },
};

export default function PrivacyPage() {
  return (
    <main>
      <section style={{ background: 'linear-gradient(135deg, #070e1a 0%, #0a1628 100%)', padding: '4rem 2rem' }}>
        <div style={{ maxWidth: 800, margin: '0 auto' }}>
          <h1 style={{ color: '#fff' }}>Privacybeleid</h1>
          <p style={{ color: 'rgba(255,255,255,0.6)' }}>Laatste update: november 2026</p>
        </div>
      </section>

      <div className="container" style={{ padding: '3rem 2rem', maxWidth: 900 }}>
        {[
          { title: '1. Verantwoordelijke', content: `${SITE_CONFIG.fullName} (${SITE_CONFIG.address.street}, ${SITE_CONFIG.address.postal} ${SITE_CONFIG.address.city}) is verantwoordelijk voor de verwerking van persoonsgegevens zoals beschreven in dit privacybeleid. KVK: ${SITE_CONFIG.kvk} | E-mail: ${SITE_CONFIG.email}` },
          { title: '2. Welke Gegevens Verzamelen Wij?', content: 'Wij verzamelen: naam, telefoonnummer, e-mailadres, kenteken/voertuigdata (voor dienstverlening), factuurgegevens. Wij verzamelen géén bijzondere persoonsgegevens.' },
          { title: '3. Waarom Verwerken Wij Uw Gegevens?', content: 'Uitvoering van de overeenkomst (dienstverlening), facturatie, wettelijke verplichtingen, en op uw verzoek voor garantieclaims.' },
          { title: '3a. E-mail met uw toestemming', content: 'Alleen als u daarvoor zelf het vakje aanvinkt (bij uw bestelling of bij een prijsaanvraag), mailen wij u af en toe over uw sleutel: een vraag om een review, een herinnering voor een reservesleutel, een tip over de batterij of een korte vraag over uw prijsaanvraag. Wij bewaren wanneer u toestemming gaf, met welke tekst en vanaf welk IP-adres, zodat wij kunnen aantonen dat u daarmee instemde. Afmelden kan altijd met één klik via de link onderaan elke e-mail, zonder in te loggen. Daarna sturen wij u geen marketingmail meer; uw e-mailadres blijft alleen op onze afmeldlijst staan, zodat dat zo blijft. E-mails over uw bestelling zelf (bevestiging, verzending) ontvangt u altijd.' },
          { title: '4. Hoe Lang Bewaren Wij Uw Gegevens?', content: 'Factuurgegevens: 7 jaar (wettelijke bewaarplicht). Overige klantgegevens: maximaal 2 jaar na laatste contact.' },
          { title: '4a. Met Wie Delen Wij Uw Gegevens?', content: 'Alleen met partijen die nodig zijn om uw bestelling uit te voeren, elk onder een verwerkersovereenkomst: Mollie (betalingen), de vervoerder die uw pakket bezorgt (naam en adres), Resend (verzending van onze e-mails), Supabase (opslag van bestellingen en klantgegevens), Vercel (hosting van de website), Upstash (beveiliging tegen misbruik), ElevenLabs en de aanbieder van hun AI-taalmodel (chat- en telefoonassistent), Twilio (telefoongesprekken met de assistent), Anthropic (hulp bij het opstellen van antwoorden op uw e-mails; een medewerker controleert en verstuurt) en OpenAI (analyse van advertenties, zonder klantgegevens). Interne meldingen aan onze medewerkers via Telegram bevatten geen gegevens van webshopklanten. Sommige van deze partijen kunnen gegevens buiten de EU verwerken; dat gebeurt dan op basis van het EU-VS-gegevensprivacykader of standaardcontractbepalingen van de Europese Commissie. Wij verkopen uw gegevens nooit.' },
          { title: '4b. Chat- en telefoonassistent (AI)', content: 'Op onze webshop en aan de telefoon kunt u chatten of spreken met een AI-assistent: een computerprogramma, geen medewerker. De assistent zoekt uw bestelling op met het bestelnummer en uw e-mailadres of postcode, registreert retourverzoeken en geeft vragen door aan een collega. Wij verwerken daarvoor wat u typt of zegt, uw bestelnummer, e-mailadres of postcode, en als u wilt dat wij contact opnemen uw naam en telefoonnummer; bij een telefoongesprek ook uw nummer. Grondslag: uitvoering van de overeenkomst; het bewaren van gesprekken voor klachtafhandeling, kwaliteit en misbruikpreventie doen wij op basis van ons gerechtvaardigd belang, waartegen u bezwaar kunt maken. De assistent draait bij ElevenLabs (verwerker), die een AI-taalmodel van een externe aanbieder gebruikt; zij gebruiken uw gegevens niet om eigen modellen te trainen. Gegevens kunnen in de VS worden verwerkt op basis van het EU-VS-gegevensprivacykader of standaardcontractbepalingen. Telefoongesprekken lopen via Twilio. De chat start pas als u daarom vraagt; daarbij laadt ElevenLabs ook een lettertype van Google. De assistent neemt geen besluiten: over retouren en terugbetalingen beslist altijd een medewerker. Gesprekken worden bij ElevenLabs na 30 dagen verwijderd en bij ons na 6 maanden (telefoon: 12 maanden). Deel geen bankgegevens of wachtwoorden in de chat. Inzage of verwijdering van een gesprek: mail ons met de datum en uw bestelnummer.' },
          { title: '5. Uw Rechten (AVG/GDPR)', content: 'U heeft het recht op inzage, correctie, verwijdering, bezwaar en dataportabiliteit. Neem contact op via ' + SITE_CONFIG.email },
          { title: '6. Cookies', content: 'Deze website gebruikt noodzakelijke cookies (nodig om de site te laten werken) en, uitsluitend met uw toestemming, cookies voor statistieken (Google Analytics 4, Microsoft Clarity — inclusief opnames van websessies) en marketing (Google Ads, DoubleClick). Zonder uw toestemming worden deze niet geplaatst. U kunt uw keuze op elk moment wijzigen of intrekken via "Cookie-instellingen" onderaan elke pagina. Een volledig overzicht per cookie staat in ons cookiebeleid op /cookiebeleid.' },
          { title: '7. Contact & Klachten', content: `Vragen? Mail naar ${SITE_CONFIG.email}. U kunt ook een klacht indienen bij de Autoriteit Persoonsgegevens (autoriteitpersoonsgegevens.nl).` },
        ].map((section) => (
          <div key={section.title} style={{ marginBottom: '2rem', paddingBottom: '2rem', borderBottom: '1px solid var(--color-border)' }}>
            <h2 style={{ fontSize: '1.15rem', marginBottom: '0.75rem' }}>{section.title}</h2>
            <p style={{ lineHeight: 1.7, fontSize: '0.95rem' }}>{section.content}</p>
          </div>
        ))}
      </div>
    </main>
  );
}
