import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_CONFIG } from '@/config/site.config';
import WithdrawalForm from './WithdrawalForm';
import styles from './page.module.css';

/**
 * The withdrawal function ("herroepingsknop"): since 19 June 2026 an online
 * shop must offer one, clearly labelled and reachable for the whole
 * withdrawal period (art. 11a Directive 2011/83/EU, BW 6:230oa). It is linked
 * from the footer on every page and from /verzending-en-retour.
 *
 * No account, no reason required, two clicks: "Doorgaan" shows what will be
 * sent, "Herroeping bevestigen" sends it. /api/herroepen mails the
 * acknowledgement with the date and time.
 */

export const metadata: Metadata = {
  title: 'Overeenkomst herroepen',
  description:
    'Herroep uw bestelling bij Autosleutel24 binnen 14 dagen na ontvangst, zonder account en zonder opgaaf van reden. U ontvangt direct een ontvangstbevestiging per e-mail.',
  alternates: { canonical: `${SITE_CONFIG.domain}/herroepen` },
};

export default function WithdrawalPage() {
  const returnAddress = `${SITE_CONFIG.fullName}, ${SITE_CONFIG.address.street}, ${SITE_CONFIG.address.postal} ${SITE_CONFIG.address.city}`;

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Overeenkomst herroepen</h1>
      <p className={styles.lead}>
        Wilt u uw bestelling ongedaan maken? Dat kan hier, zonder account en zonder opgaaf van
        reden. Na het versturen ontvangt u direct een ontvangstbevestiging per e-mail.
      </p>

      <section className={styles.info} aria-labelledby="herroepen-uitleg">
        <h2 id="herroepen-uitleg" className={styles.infoTitle}>Goed om te weten</h2>
        <ul>
          <li>
            U heeft <strong>14 dagen bedenktijd</strong>, te rekenen vanaf de dag waarop u (of
            iemand namens u) het artikel heeft ontvangen.
          </li>
          <li>Uit de verpakking halen en bekijken mag, zoals in een winkel.</li>
          <li>
            Stuur het artikel binnen 14 dagen na uw herroeping terug naar {returnAddress}. De
            retourkosten zijn voor uw rekening.
          </li>
          <li>
            Wij betalen binnen 14 dagen na ontvangst van uw herroeping terug, inclusief de standaard
            verzendkosten. Wij mogen wachten tot wij het artikel hebben ontvangen of u heeft
            aangetoond dat u het heeft teruggestuurd.
          </li>
          <li>
            Sleutels die wij op uw verzoek hebben gefreesd, ingeleerd of waarin wij elektronica
            hebben overgezet, zijn op maat gemaakt; daarvoor geldt de bedenktijd normaal niet. U kunt
            dit formulier altijd gebruiken — wij laten u weten als dat bij uw bestelling speelt.
          </li>
        </ul>
        <p className={styles.more}>
          De volledige regeling staat bij{' '}
          <Link href="/verzending-en-retour#retour">verzending, retour en garantie</Link>. Liever per
          e-mail? Stuur uw herroeping naar <a href={`mailto:${SITE_CONFIG.email}`}>{SITE_CONFIG.email}</a>.
        </p>
      </section>

      <WithdrawalForm />
    </div>
  );
}
