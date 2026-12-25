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
          <p style={{ color: 'rgba(255,255,255,0.6)' }}>Laatste update: december 2026</p>
        </div>
      </section>

      <div className="container" style={{ padding: '3rem 2rem', maxWidth: 900 }}>
        {[
          { title: '1. Verantwoordelijke', content: `${SITE_CONFIG.fullName} (${SITE_CONFIG.address.street}, ${SITE_CONFIG.address.postal} ${SITE_CONFIG.address.city}) is verantwoordelijk voor de verwerking van persoonsgegevens zoals beschreven in dit privacybeleid. KVK: ${SITE_CONFIG.kvk} | E-mail: ${SITE_CONFIG.email}` },
          { title: '2. Welke Gegevens Verzamelen Wij?', content: 'Wij verzamelen: naam, bezorgadres, telefoonnummer, e-mailadres, kenteken/voertuigdata (voor dienstverlening), factuurgegevens, uw IP-adres (om misbruik van formulieren te voorkomen) en, als u de chat gebruikt, de inhoud van dat gesprek. Stuurt u uw sleutel naar ons op, dan vragen wij een kopie van uw kentekenbewijs. Wij verzamelen géén bijzondere persoonsgegevens.' },
          { title: '3. Waarom Verwerken Wij Uw Gegevens?', content: 'Uitvoering van de overeenkomst (dienstverlening), facturatie, wettelijke verplichtingen, en op uw verzoek voor garantieclaims.' },
          { title: '3a. E-mail met uw toestemming', content: 'Alleen als u daarvoor zelf het vakje aanvinkt (bij uw bestelling, bij een prijsaanvraag of bij het aanvragen van een kortingscode), mailen wij u af en toe over uw sleutel: een vraag om een review, een herinnering voor een reservesleutel, een tip over de batterij, een korte vraag over uw prijsaanvraag of tips en aanbiedingen over autosleutels. Vraagt u alleen een kortingscode aan, dan ontvangt u alleen die code. Wij bewaren wanneer u toestemming gaf, met welke tekst en vanaf welk IP-adres, zodat wij kunnen aantonen dat u daarmee instemde. Afmelden kan altijd met één klik via de link onderaan elke e-mail, zonder in te loggen. Daarna sturen wij u geen marketingmail meer; uw e-mailadres blijft alleen op onze afmeldlijst staan, zodat dat zo blijft. E-mails over uw bestelling zelf (bevestiging, verzending) ontvangt u altijd.' },
          { title: '4. Hoe Lang Bewaren Wij Uw Gegevens?', content: 'Factuurgegevens: 7 jaar (wettelijke bewaarplicht). Overige klantgegevens: maximaal 2 jaar na laatste contact.' },
          { title: '4a. Met Wie Delen Wij Uw Gegevens?', content: 'Alleen met partijen die nodig zijn om uw bestelling uit te voeren, of om de website te laten werken: Mollie (betalingen), de vervoerder die uw pakket bezorgt (DHL, PostNL, UPS of GLS; naam en adres), Resend (verzending van onze e-mails), Supabase (opslag van bestellingen, klantgegevens en chatgesprekken), Vercel (hosting van de website) en Upstash (telt het aantal verzoeken per IP-adres tegen misbruik). Gebruikt u de chat, dan verwerkt Anthropic uw berichten om een antwoord te geven. Zoekt u op kenteken, dan vragen wij de voertuiggegevens op bij de RDW; vult u bij het afrekenen uw postcode en huisnummer in, dan zoeken wij de straat op bij PDOK (Kadaster). Beide krijgen niet uw naam of IP-adres. Neemt u contact op via WhatsApp, dan verwerkt WhatsApp (Meta) uw bericht volgens zijn eigen voorwaarden. Sommige van deze partijen kunnen gegevens buiten de EU verwerken; dat gebeurt dan op basis van het EU-VS-gegevensprivacykader of standaardcontractbepalingen van de Europese Commissie. Heeft u cookies voor statistieken toegestaan, dan ontvangen Google (Analytics) en Microsoft (Clarity) gegevens over uw bezoek; heeft u marketingcookies toegestaan, dan ontvangen Google (Ads), Microsoft (Advertising), OpenAI (Ads) en, als wij daar adverteren, Meta die. Heeft u marketingcookies toegestaan en rondt u een bestelling af, dan melden wij die aankoop ook vanaf onze eigen server aan Meta: het bestelnummer, het bedrag en de artikelen, uw IP-adres en browsertype, en uw e-mailadres en telefoonnummer in gehashte (onleesbaar gemaakte) vorm, zodat Meta de aankoop aan een advertentie kan koppelen. Zonder die toestemming sturen wij Meta niets. Met marketingcookies vraagt Google u na uw betaling of het u na levering een korte enquête over uw bestelling mag mailen (Google Klantenreviews). Google ontvangt daarvoor uw e-mailadres, bestelnummer, land en de verwachte leverdatum. Wij verkopen uw gegevens nooit.' },
          { title: '5. Uw Rechten (AVG/GDPR)', content: 'U heeft het recht op inzage, correctie, verwijdering, beperking van de verwerking, bezwaar en dataportabiliteit. Toestemming die u gaf, kunt u altijd weer intrekken. Neem contact op via ' + SITE_CONFIG.email + '. Bij een verzoek tot verwijdering maken wij uw gegevens in onze bestellingen en aanvragen anoniem; alleen de factuurgegevens bewaren wij nog tot de wettelijke termijn van 7 jaar voorbij is.' },
          { title: '6. Cookies', content: 'Deze website gebruikt noodzakelijke cookies (nodig om de site te laten werken) en, uitsluitend met uw toestemming, cookies voor statistieken (Google Analytics 4, Microsoft Clarity — inclusief opnames van websessies) en marketing (Google Ads, DoubleClick, Google Klantenreviews, Microsoft Advertising, OpenAI Ads en Meta). Zonder uw toestemming worden deze niet geplaatst en worden de scripts van deze partijen niet geladen. U kunt uw keuze op elk moment wijzigen of intrekken via "Cookie-instellingen" onderaan elke pagina. Een volledig overzicht per cookie staat in ons cookiebeleid op /cookiebeleid.' },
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
