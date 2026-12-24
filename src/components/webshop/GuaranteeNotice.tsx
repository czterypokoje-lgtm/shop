import { useId } from 'react';
import { withBase } from '@/lib/base';
import s from './GuaranteeNotice.module.css';

/*
 * The EU harmonised notice on the legal guarantee of conformity, mandatory in
 * webshops since 27 September 2026 (BW 6:230m, Directive (EU) 2024/825,
 * Implementing Regulation (EU) 2025/1960).
 *
 * The two files in public/wettelijke-garantie are the European Commission's
 * own Dutch colour version, byte for byte. Never redraw, recolour, crop,
 * translate or optimise them: any change makes the notice invalid. Source:
 * https://commission.europa.eu/publications/practical-guidelines-and-high-resolution-vector-files-eu-notice-and-label-product-guarantees_en
 *
 * The Commission's guidelines (2.3) allow a clearly named link that opens the
 * full notice on the first click, on the product page and at the checkout. The
 * terms alone are not enough. The EU GARAN label is something else and is only
 * for goods whose maker gives more than two years; we sell none.
 */
export const GUARANTEE_LABEL = 'Uw recht op wettelijke garantie';
/** The address printed under the QR code in the notice; the rules ask for it as a clickable link as well. */
export const GUARANTEE_URL = 'https://europa.eu/youreurope/garantie';
const SVG = '/wettelijke-garantie/eu-kennisgeving-nl.svg';
const PDF = '/wettelijke-garantie/eu-kennisgeving-nl.pdf';

/** The notice itself, whole and at a size that can be read; on a phone it scrolls sideways instead of shrinking. */
export function GuaranteeArtwork() {
  return (
    <>
      <div className={s.frame} role="region" aria-label="Kennisgeving wettelijke garantie" tabIndex={0}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={withBase(SVG)} width={595} height={842} loading="lazy" className={s.art}
          alt="Officiële EU-kennisgeving: Wettelijke garantie. Minimaal twee jaar bescherming dankzij de wettelijke garantie voor goederen die in de Europese Unie worden verkocht. De volledige tekst staat op de pagina Wettelijke garantie." />
      </div>
      <p className={s.links}>
        <a href={GUARANTEE_URL} target="_blank" rel="noopener noreferrer">europa.eu/youreurope/garantie</a>
        <a href={withBase(PDF)} target="_blank" rel="noopener">Openen als pdf</a>
        <a href={withBase('/wettelijke-garantie')} target="_blank" rel="noopener">Tekst van de kennisgeving</a>
      </p>
    </>
  );
}

/** The link that opens the notice. A native popover: works before hydration, inside the checkout form and inside the buy panel's dialog. */
export default function GuaranteeNotice() {
  const id = useId();
  return (
    <>
      <button type="button" popoverTarget={id} className={s.open}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /></svg>
        {GUARANTEE_LABEL}
      </button>
      <div id={id} popover="auto" className={s.pop} role="dialog" aria-label={GUARANTEE_LABEL}>
        <button type="button" popoverTarget={id} popoverTargetAction="hide" className={s.close}>Sluiten ×</button>
        <GuaranteeArtwork />
      </div>
    </>
  );
}
