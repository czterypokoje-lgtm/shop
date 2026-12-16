import type { Metadata } from 'next';
import Link from 'next/link';
import InfoPage from '@/components/webshop/InfoPage';
import { SITE_CONFIG } from '@/config/site.config';
import { withdraw } from './actions';

export const metadata: Metadata = {
  title: 'Overeenkomst herroepen',
  description: 'Herroep uw bestelling bij Autosleutel24 binnen 14 dagen na ontvangst. Vul het formulier in en u ontvangt direct een ontvangstbevestiging per e-mail.',
  alternates: { canonical: `${SITE_CONFIG.domain}/herroepen` },
};

const field: React.CSSProperties = { width: '100%', padding: '.7rem .8rem', border: '1.5px solid var(--shop-line, #e5e7eb)', borderRadius: 'var(--shop-radius)', fontSize: '1rem', boxSizing: 'border-box', fontFamily: 'inherit' };
const when = (iso: string) => new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Amsterdam' }).format(new Date(iso));

/** The withdrawal button the law asks for: reachable from the footer, the returns page, every order page and the confirmation mail. */
export default async function WithdrawPage({ searchParams }: { searchParams: Promise<{ order?: string; ok?: string; mail?: string; fout?: string }> }) {
  const sp = await searchParams;
  const okAt = sp.ok && !Number.isNaN(Date.parse(sp.ok)) ? when(sp.ok) : null;

  return (
    <InfoPage crumb="Herroepen" title="Overeenkomst herroepen" lead="Als consument mag u een bestelling binnen 14 dagen na ontvangst zonder opgave van reden herroepen. Vul het formulier in; u ontvangt direct een ontvangstbevestiging met datum en tijd.">
      {okAt ? (
        <div role="status" style={{ background: '#edf7ee', border: '1px solid #b7dfb9', borderRadius: 'var(--shop-radius)', padding: '1rem 1.1rem' }}>
          <p style={{ margin: '0 0 .5rem' }}><strong>Uw herroeping is ontvangen op {okAt}.</strong></p>
          <p style={{ margin: 0 }}>
            {sp.mail === 'max' ? 'Wij hebben uw herroeping ontvangen. Naar dit e-mailadres zijn vandaag al meerdere bevestigingen gestuurd, daarom volgt nu geen nieuwe e-mail. Bewaar deze pagina als bewijs.' : sp.mail === '0' ? 'De bevestigingsmail kon niet worden verstuurd; wij nemen contact met u op. Bewaar deze pagina als bewijs.' : 'De ontvangstbevestiging is naar uw e-mailadres gestuurd.'}{' '}
            Stuur het artikel binnen 14 dagen naar {SITE_CONFIG.fullName}, {SITE_CONFIG.address.street}, {SITE_CONFIG.address.postal} {SITE_CONFIG.address.city}, met uw bestelnummer. Wij betalen binnen 14 dagen terug zodra het artikel binnen is.
          </p>
        </div>
      ) : (
        <form action={withdraw} style={{ display: 'grid', gap: '.9rem', maxWidth: 480 }}>
          {sp.fout && (
            <p role="alert" style={{ background: '#fbe9e6', border: '1px solid #f0bdb2', color: '#a01f16', borderRadius: 'var(--shop-radius)', padding: '.7rem .8rem', margin: 0 }}>
              {sp.fout === 'te-vaak' ? 'Te veel pogingen. Probeer het over een uur opnieuw, of mail ons.' : 'Vul alle velden in en controleer uw e-mailadres.'}
            </p>
          )}
          <p style={{ margin: 0 }}>Aan: {SITE_CONFIG.fullName}, {SITE_CONFIG.address.street}, {SITE_CONFIG.address.postal} {SITE_CONFIG.address.city}, {SITE_CONFIG.email}</p>
          <p style={{ margin: 0 }}>Ik deel u hierbij mede dat ik onze overeenkomst betreffende de verkoop van de volgende producten herroep:</p>
          <label>Bestelnummer<input name="order" required defaultValue={sp.order ?? ''} placeholder="AS24-26-ABC123" autoComplete="off" style={field} /></label>
          <label>Artikelen die u herroept<textarea name="items" required rows={2} placeholder="bijv. 1× Sleutelbehuizing VW 3-knops" style={field} /></label>
          <label>Uw naam<input name="name" required autoComplete="name" style={field} /></label>
          <label>E-mailadres van de bestelling<input name="email" type="email" required autoComplete="email" style={field} /></label>
          <label>Toelichting (niet verplicht)<textarea name="reason" rows={2} style={field} /></label>
          <button type="submit" style={{ background: 'var(--shop-accent)', color: '#fff', border: 'none', padding: '.9rem 1rem', borderRadius: 'var(--shop-radius)', fontWeight: 700, fontSize: '1rem', cursor: 'pointer' }}>Herroeping bevestigen</button>
          <p style={{ fontSize: '.85rem', color: '#64748b', margin: 0 }}>
            Niet van toepassing op sleutels die wij op uw verzoek hebben gefreesd of ingeleerd (op maat gemaakt) en op zakelijke bestellingen. Een gebruikte, ingeleerde, gefreesde of geopende sleutel is niet meer te verkopen; daarvoor krijgt u bij retour niets terug. Zie <Link href="/verzending-en-retour#retour">retourneren</Link>.
          </p>
        </form>
      )}
    </InfoPage>
  );
}
