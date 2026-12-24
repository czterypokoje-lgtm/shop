import type { Metadata } from 'next';
import Link from 'next/link';
import InfoPage from '@/components/webshop/InfoPage';
import { GuaranteeArtwork } from '@/components/webshop/GuaranteeNotice';
import { SITE_CONFIG } from '@/config/site.config';

export const metadata: Metadata = {
  title: 'Uw recht op wettelijke garantie',
  description: 'De officiële Europese kennisgeving over de wettelijke garantie op producten die u in onze webshop koopt.',
  alternates: { canonical: `${SITE_CONFIG.domain}/wettelijke-garantie` },
};

/** The full notice on a page of its own, with its words as text for screen readers. The text below is the notice's own, word for word. */
export default function LegalGuaranteePage() {
  return (
    <InfoPage crumb="Wettelijke garantie" title="Uw recht op wettelijke garantie" lead="Op alles wat u als consument bij ons koopt, geldt de wettelijke garantie. Hieronder staat de officiële Europese kennisgeving.">
      <GuaranteeArtwork />
      <h2>De tekst van de kennisgeving</h2>
      <p><strong>Minimaal twee jaar bescherming dankzij de wettelijke garantie</strong> voor goederen die in de Europese Unie worden verkocht.</p>
      <p>Consumenten kunnen hun rechten doen gelden op grond van de wettelijke conformiteitsgarantie, bijvoorbeeld als goederen:</p>
      <ul>
        <li>niet met de beschrijving overeenstemmen;</li>
        <li>niet naar behoren functioneren.</li>
      </ul>
      <p><strong>Verkopers zijn aansprakelijk</strong> voor elk conformiteitsgebrek dat bestond bij de levering van de goederen en dat binnen de wettelijke garantieperiode aan het licht komt. Verkopers moeten in een dergelijke situatie het volgende aanbieden:</p>
      <ul>
        <li><strong>gratis reparatie</strong> of <strong>gratis vervanging;</strong></li>
        <li>in sommige gevallen, <strong>gedeeltelijke</strong> of <strong>volledige terugbetaling</strong>.</li>
      </ul>
      <p>Sommige landen hebben een langere wettelijke garantieperiode. Voor tweedehandsartikelen kan de garantieperiode korter zijn, maar niet korter dan één jaar.</p>
      <p>Als u meer wilt weten over uw rechten in een bepaald land, kunt u de QR-code hieronder scannen of de verkoper om informatie vragen.</p>
      <h3>Wat moet u doen als u niet-conforme goederen ontvangt</h3>
      <ul>
        <li>Neem zo spoedig mogelijk contact op met de verkoper om het probleem te melden.</li>
        <li>Verstrek een aankoopbewijs, zoals een bon, een factuur of een rekeningafschrift.</li>
      </ul>
      <p>Verkopers en producenten kunnen ook commerciële garanties aanbieden, die los van de wettelijke garantie van toepassing zijn. Dit GARAN-label bijvoorbeeld staat voor een commerciële levensduurgarantie die kosteloos door de producent wordt aangeboden en het volledige goed dekt.</p>
      <h2>Een probleem melden bij ons</h2>
      <p>Mail {SITE_CONFIG.email} of bel {SITE_CONFIG.phone}, met uw bestelnummer. Zie ook <Link href="/verzending-en-retour">verzending, retour en garantie</Link>.</p>
    </InfoPage>
  );
}
