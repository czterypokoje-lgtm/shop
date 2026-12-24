import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_CONFIG } from '@/config/site.config';
import ConsentPreferencesButton from '@/components/ConsentBanner/ConsentPreferencesButton';

export const metadata: Metadata = {
  title: 'Cookiebeleid',
  description:
    'Welke cookies Autosleutel24 gebruikt, waarvoor, hoe lang ze bewaard blijven en hoe u uw toestemming wijzigt of intrekt.',
  alternates: { canonical: `${SITE_CONFIG.domain}/cookiebeleid` },
};

/**
 * Replaces the iubenda-hosted cookie policy, which returned 404.
 *
 * The list below describes what the site actually loads. The previous policy
 * claimed only "analytische cookies (Google Analytics 4, geanonimiseerd)"
 * while Google Ads, DoubleClick and Microsoft Clarity session recording were
 * also running — stating that inaccurately is itself a breach.
 */

const CATEGORIES = [
  {
    name: 'Noodzakelijk',
    consent: 'Altijd actief — geen toestemming vereist',
    intro:
      'Nodig om de website te laten werken en om uw cookiekeuze te onthouden. Deze cookies worden niet gebruikt om u te volgen.',
    rows: [
      ['as24_consent', 'Autosleutel24', 'Onthoudt uw cookiekeuze', '6 maanden'],
      ['as24:auto (opslag in uw browser)', 'Autosleutel24', 'Onthoudt de auto en het kenteken die u invult, zodat u ze niet twee keer hoeft in te vullen', 'Tot u het tabblad sluit'],
      ['vak_session', 'Autosleutel24', 'Houdt u ingelogd met uw vakhandelaccount en toont uw prijzen; alleen als u inlogt', '30 dagen'],
      ['as24:welkom (opslag in uw browser)', 'Autosleutel24', 'Onthoudt dat u de welkomstkorting al heeft gezien, zodat die melding niet terugkomt', 'Tot u uw browsergegevens wist'],
      ['as24_cart_v1, wishlist, as24-coupon (opslag in uw browser)', 'Autosleutel24', 'Onthoudt uw winkelmand, uw bewaarde artikelen en het e-mailadres waarop u een kortingscode aanvroeg', 'Tot u uw browsergegevens wist'],
      ['as24-chat-v2, as24_review_buyer (opslag in uw browser)', 'Autosleutel24', 'Houdt uw chatgesprek vast en, tijdens het betalen, uw e-mailadres en land', 'Tot u het tabblad sluit'],
    ],
  },
  {
    name: 'Statistieken',
    consent: 'Alleen met uw toestemming',
    intro:
      'Helpt ons te begrijpen welke pagina’s werken. Microsoft Clarity maakt daarbij opnames van websessies (muisbewegingen, klikken en scrollgedrag).',
    rows: [
      ['_ga, _ga_*', 'Google Analytics 4', 'Onderscheidt bezoekers en sessies', '2 jaar'],
      ['_clck', 'Microsoft Clarity', 'Koppelt sessies aan één bezoeker', '1 jaar'],
      ['_clsk', 'Microsoft Clarity', 'Bundelt paginaweergaven in één sessie', '1 dag'],
      ['CLID', 'Microsoft Clarity', 'Identificeert het apparaat', '1 jaar'],
      ['as24_first_touch (opslag in uw browser)', 'Autosleutel24', 'Onthoudt via welke pagina of advertentie u binnenkwam; ook bij toestemming voor marketing', 'Tot u het tabblad sluit'],
    ],
  },
  {
    name: 'Marketing',
    consent: 'Alleen met uw toestemming',
    intro:
      'Meet welke advertentie tot een aanvraag heeft geleid en maakt relevantere advertenties mogelijk.',
    rows: [
      ['_gcl_au', 'Google Ads', 'Meet conversies uit advertenties', '90 dagen'],
      ['IDE, test_cookie', 'Google DoubleClick', 'Advertentiemeting en -targeting', 'max. 1 jaar'],
      ['_uetsid, _uetvid, MUID', 'Microsoft Advertising (Bing)', 'Meet conversies uit advertenties', 'max. 13 maanden'],
      ['NID, __Secure-*', 'Google Klantenreviews', 'Vraagt na uw betaling of Google u na levering een korte enquête mag mailen; Google krijgt daarvoor uw e-mailadres, bestelnummer, land en verwachte leverdatum', 'max. 13 maanden'],
      ['__oppref, __oppcref', 'OpenAI Ads', 'Meet conversies uit advertenties van OpenAI', '30 dagen'],
      ['_fbp, _fbc', 'Meta (Facebook en Instagram)', 'Meet conversies uit advertenties op Facebook en Instagram', '90 dagen'],
    ],
  },
];

const cell: React.CSSProperties = {
  padding: '0.6rem 0.75rem',
  borderBottom: '1px solid var(--color-border, #e4e9ed)',
  fontSize: '0.875rem',
  verticalAlign: 'top',
  textAlign: 'left',
};

export default function CookiePage() {
  return (
    <main>
      <section
        style={{
          background: 'linear-gradient(135deg, #070e1a 0%, #0a1628 100%)',
          padding: '4rem 2rem',
        }}
      >
        <div style={{ maxWidth: 800, margin: '0 auto' }}>
          <h1 style={{ color: '#fff' }}>Cookiebeleid</h1>
          <p style={{ color: 'rgba(255,255,255,0.6)' }}>
            Laatste update: {new Date().toLocaleDateString('nl-NL')}
          </p>
        </div>
      </section>

      <div className="container" style={{ padding: '3rem 2rem', maxWidth: 900 }}>
        <p style={{ lineHeight: 1.7, fontSize: '0.95rem', marginBottom: '2rem' }}>
          Een cookie is een klein tekstbestand dat bij uw bezoek op uw apparaat
          wordt opgeslagen. Wij plaatsen alleen noodzakelijke cookies zonder uw
          toestemming. Cookies voor statistieken en marketing worden pas
          geplaatst nadat u daarvoor toestemming heeft gegeven.
        </p>

        {CATEGORIES.map((cat) => (
          <div key={cat.name} style={{ marginBottom: '2.5rem' }}>
            <h2 style={{ fontSize: '1.15rem', marginBottom: '0.35rem' }}>{cat.name}</h2>
            <p
              style={{
                fontSize: '0.8125rem',
                fontWeight: 700,
                color: '#0d5f70',
                margin: '0 0 0.6rem',
              }}
            >
              {cat.consent}
            </p>
            <p style={{ lineHeight: 1.7, fontSize: '0.95rem', marginBottom: '1rem' }}>
              {cat.intro}
            </p>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 520 }}>
                <thead>
                  <tr>
                    <th style={{ ...cell, fontWeight: 700 }}>Cookie</th>
                    <th style={{ ...cell, fontWeight: 700 }}>Aanbieder</th>
                    <th style={{ ...cell, fontWeight: 700 }}>Doel</th>
                    <th style={{ ...cell, fontWeight: 700 }}>Bewaartermijn</th>
                  </tr>
                </thead>
                <tbody>
                  {cat.rows.map((r) => (
                    <tr key={r[0]}>
                      <td style={{ ...cell, fontFamily: 'monospace' }}>{r[0]}</td>
                      <td style={cell}>{r[1]}</td>
                      <td style={cell}>{r[2]}</td>
                      <td style={cell}>{r[3]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}

        <div
          style={{
            marginBottom: '2rem',
            paddingBottom: '2rem',
            borderBottom: '1px solid var(--color-border, #e4e9ed)',
          }}
        >
          <h2 style={{ fontSize: '1.15rem', marginBottom: '0.75rem' }}>
            Uw toestemming wijzigen of intrekken
          </h2>
          <p style={{ lineHeight: 1.7, fontSize: '0.95rem' }}>
            U kunt uw keuze op elk moment aanpassen. Intrekken is net zo
            eenvoudig als geven en heeft geen gevolgen voor het gebruik van deze
            website. Klik hiervoor op{' '}
            <ConsentPreferencesButton /> — ook onderaan elke pagina te vinden.
          </p>
        </div>

        <div>
          <h2 style={{ fontSize: '1.15rem', marginBottom: '0.75rem' }}>
            Doorgifte en vragen
          </h2>
          <p style={{ lineHeight: 1.7, fontSize: '0.95rem' }}>
            Google, Microsoft, Meta en OpenAI kunnen gegevens verwerken buiten de Europese
            Economische Ruimte. Meer over hoe wij met persoonsgegevens omgaan
            leest u in ons <Link href="/privacybeleid">privacybeleid</Link>.
            Vragen? Mail naar {SITE_CONFIG.email}. U kunt ook een klacht
            indienen bij de Autoriteit Persoonsgegevens
            (autoriteitpersoonsgegevens.nl).
          </p>
        </div>
      </div>
    </main>
  );
}
