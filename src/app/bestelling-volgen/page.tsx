import type { Metadata } from 'next';
import InfoPage from '@/components/webshop/InfoPage';
import { SITE_CONFIG } from '@/config/site.config';
import { findOrder } from './actions';

export const metadata: Metadata = {
  title: 'Bestelling volgen',
  description: 'Volg de status van uw bestelling bij Autosleutel24: betaald, in behandeling, verzonden met track & trace. Vul uw bestelnummer en postcode in.',
  alternates: { canonical: `${SITE_CONFIG.domain}/bestelling-volgen` },
};

const field: React.CSSProperties = { width: '100%', padding: '.7rem .8rem', border: '1.5px solid var(--shop-line, #e5e7eb)', borderRadius: 'var(--shop-radius)', fontSize: '1rem', boxSizing: 'border-box' };

export default async function TrackOrderPage({ searchParams }: { searchParams: Promise<{ fout?: string }> }) {
  const { fout } = await searchParams;
  return (
    <InfoPage crumb="Bestelling volgen" title="Waar is mijn bestelling?" lead="Vul uw bestelnummer en postcode in. Beide staan in de bevestigingsmail.">
      <form action={findOrder} style={{ display: 'grid', gap: '.9rem', maxWidth: 420 }}>
        {fout && (
          <p role="alert" style={{ background: '#fbe9e6', border: '1px solid #f0bdb2', color: '#a01f16', borderRadius: 'var(--shop-radius)', padding: '.7rem .8rem', margin: 0 }}>
            {fout === 'te-vaak' ? 'Te veel pogingen. Probeer het over een uur opnieuw.' : 'Geen bestelling gevonden bij dit bestelnummer en deze postcode. Controleer beide in uw bevestigingsmail.'}
          </p>
        )}
        <label>Bestelnummer<input name="order" required placeholder="AS24-26-ABC123" autoComplete="off" style={field} /></label>
        <label>Postcode van het bezorgadres<input name="postcode" required placeholder="1011 AB" autoComplete="postal-code" style={field} /></label>
        <button type="submit" style={{ background: 'var(--shop-accent)', color: '#fff', border: 'none', padding: '.9rem 1rem', borderRadius: 'var(--shop-radius)', fontWeight: 700, fontSize: '1rem', cursor: 'pointer' }}>Bestelling bekijken</button>
      </form>
      <p>Geen bevestigingsmail ontvangen? Kijk in uw spam, of bel {SITE_CONFIG.phone} — dan zoeken wij de bestelling voor u op.</p>
    </InfoPage>
  );
}
