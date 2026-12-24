import type { Metadata } from 'next';
import Link from 'next/link';
import InfoPage from '@/components/webshop/InfoPage';
import { SITE_CONFIG } from '@/config/site.config';
import PrintButton from './PrintButton';

export const metadata: Metadata = {
  title: 'Modelformulier voor herroeping',
  description: 'Het wettelijke modelformulier voor herroeping, om in te vullen, af te drukken en naar ons terug te sturen.',
  alternates: { canonical: `${SITE_CONFIG.domain}/modelformulier-herroeping` },
};

const line: React.CSSProperties = { display: 'block', borderBottom: '1px solid #64748b', height: '2rem' };
const a = SITE_CONFIG.address;

/**
 * The statutory form (Directive 2011/83/EU, annex I part B; BW 6:230m lid 1
 * onder h), in the words of the Dutch text of the directive with our own
 * details filled in where it asks for them. Do not reword it.
 */
export default function WithdrawalFormPage() {
  return (
    <InfoPage crumb="Modelformulier voor herroeping" title="Modelformulier voor herroeping" lead="U mag dit formulier gebruiken om uw bestelling te herroepen, maar dat hoeft niet. Online herroepen of een gewone e-mail kan ook.">
      <style>{`@media print { body > :not(.webshop-main), .webshop-main section, .webshop-main article ~ div, .no-print { display: none !important } }`}</style>
      <p className="no-print"><PrintButton /></p>
      <p className="no-print">Liever online? Gebruik <Link href="/herroepen">Overeenkomst herroepen</Link>; u ontvangt dan direct een ontvangstbevestiging.</p>

      <h2>Modelformulier voor herroeping</h2>
      <p>(dit formulier alleen invullen en terugzenden als u de overeenkomst wilt herroepen)</p>
      <ul>
        <li>Aan: {SITE_CONFIG.fullName}, {a.street}, {a.postal} {a.city}, {SITE_CONFIG.email}</li>
        <li>Ik/Wij (*) deel/delen (*) u hierbij mede dat ik/wij (*) onze overeenkomst betreffende de verkoop van de volgende goederen/levering van de volgende dienst (*) herroep/herroepen (*)<span style={line} /><span style={line} /></li>
        <li>Besteld op (*)/Ontvangen op (*)<span style={line} /></li>
        <li>Naam/Namen consument(en)<span style={line} /></li>
        <li>Adres consument(en)<span style={line} /><span style={line} /></li>
        <li>Handtekening van consument(en) (alleen wanneer dit formulier op papier wordt ingediend)<span style={line} /></li>
        <li>Datum<span style={line} /></li>
      </ul>
      <p>(*) Doorhalen wat niet van toepassing is.</p>
    </InfoPage>
  );
}
