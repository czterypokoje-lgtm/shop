import type { Metadata } from 'next';
import { withBase } from '@/lib/base';
import './globals.css';
import Script from 'next/script';
import { IBM_Plex_Serif } from 'next/font/google';
import { ContactClicks } from '@/components/webshop/TrackView';
import ConsentBanner from '@/components/ConsentBanner/ConsentBanner';
import WhatsAppButton from '@/components/WhatsAppButton/WhatsAppButton';
import ChatButton from '@/components/ChatButton/ChatButton';
import { chatEnabled } from '@/lib/chat/guards';
import AdVisitBeacon from '@/components/Tracking/AdVisitBeacon';
import FirstTouchCapture from '@/components/Tracking/FirstTouchCapture';
import WebshopNavigation from '@/components/webshop/WebshopNavigation';
import WelcomePrompt from '@/components/webshop/WelcomePrompt';
import CouponSignup from '@/components/webshop/CouponSignup';
import { couponReady } from '@/lib/couponCode';
import WebshopFooter from '@/components/webshop/WebshopFooter';
import { SITE_CONFIG, SHOP_INDEXABLE } from '@/config/site.config';

// Fetched at build time and served from our own domain: no visitor's address goes to Google for a font.
const plexSerif = IBM_Plex_Serif({ weight: ['500', '600'], subsets: ['latin', 'latin-ext'], variable: '--font-plex-serif' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_CONFIG.domain),
  title: {
    template: '%s | Autosleutel24 Shop',
    default: 'Autosleutels, behuizingen en afstandsbedieningen | Autosleutel24 Shop',
  },
  description: 'Autosleutels, sleutelbehuizingen, afstandsbedieningen en batterijen voor alle merken. Prijzen incl. btw, verzonden binnen 2–3 werkdagen.',
  openGraph: {
    type: 'website',
    locale: 'nl_NL',
    siteName: `${SITE_CONFIG.name} Shop`,
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  icons: {
    icon: [
      { url: withBase('/favicon.ico'), sizes: 'any' },
      { url: withBase('/icon.png'), type: 'image/png', sizes: '512x512' },
    ],
    apple: [{ url: withBase('/apple-icon.png'), sizes: '180x180', type: 'image/png' }],
  },
  /*
   * Open to search engines since 22-10-2026. SHOP_INDEXABLE=0 in Vercel plus
   * a redeploy closes it again; this line and robots.ts both read it. Workshop stock stays noindex either way
   * (src/lib/focus.ts).
   */
  // Google Merchant Center: online store claim (22-10-2026).
  verification: { google: '9pB-P7HYgyVPFmvO7frcVHpa9y7Lv4lYy5zvjbiXXaU' },
  robots: SHOP_INDEXABLE
    ? { index: true, follow: true, googleBot: { index: true, follow: true, 'max-snippet': -1, 'max-image-preview': 'large' } }
    : { index: false, follow: false, googleBot: { index: false, follow: false } },
};

const storeSchema = {
  '@context': 'https://schema.org',
  '@type': 'OnlineStore',
  '@id': `${SITE_CONFIG.domain}/#store`,
  name: `${SITE_CONFIG.name} Shop`,
  // The seller of record; the shop trades under the Autosleutel24 name.
  legalName: SITE_CONFIG.fullName,
  identifier: { '@type': 'PropertyValue', propertyID: 'KvK', value: SITE_CONFIG.kvk },
  // One stock, shipped nationwide: no city pages, the whole country is the area.
  areaServed: { '@type': 'Country', name: 'Nederland', identifier: 'NL' },
  url: SITE_CONFIG.domain,
  email: SITE_CONFIG.email,
  telephone: SITE_CONFIG.phoneTel,
  ...(SITE_CONFIG.btw ? { vatID: SITE_CONFIG.btw } : {}),
  address: {
    '@type': 'PostalAddress',
    streetAddress: SITE_CONFIG.address.street,
    postalCode: SITE_CONFIG.address.postal,
    addressLocality: SITE_CONFIG.address.city,
    addressCountry: SITE_CONFIG.address.country,
  },
  inLanguage: 'nl-NL',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl" className={plexSerif.variable}>
      <head>
        <meta name="theme-color" content="#0d2137" />
        <script
          id="schema-store"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(storeSchema) }}
        />
      </head>
      <body>
        {/* No Google, Microsoft, Meta or OpenAI tag here: each one is loaded by lib/consent.ts, after the visitor has agreed to it. */}
        <WebshopNavigation />
        <main className="webshop-main">{children}</main>
        {couponReady() && <CouponSignup place="band" />}
        <WebshopFooter />
        <WhatsAppButton />
        {/* The AI chat agent replaces the ElevenLabs button while CHAT_AGENT_ENABLED=1; both would sit in the same corner. */}
        {chatEnabled(process.env) ? <Script src={withBase('/embed/as24-chat.js')} strategy="lazyOnload" /> : <ChatButton />}
        {couponReady() && <WelcomePrompt />}
        <AdVisitBeacon />
        {/* Remembers where the visit began, after consent only, so an order can say where it came from. */}
        <FirstTouchCapture />
        <ConsentBanner />
        <ContactClicks />
      </body>
    </html>
  );
}
