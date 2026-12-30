'use client';
import GoogleRating from './GoogleRating';
import DeliveryPromise from './DeliveryPromise';
import { ASSURANCES } from '@/lib/assurances';
import { PAYMENT_METHODS } from '@/lib/payments';
import { LOGOS } from '@/components/webshop/PaymentMethods';
import { withBase } from '@/lib/base';
import { formatPrice, FREE_SHIPPING_FROM, FREE_SHIPPING_FROM_BE, SHIPPING_COST, SHIPPING_COST_BE } from '@/lib/money';
import React, { useState } from 'react';
import {
  BUY_EVENT,
  servicesFor,
  SERVICE_SURCHARGE,
  type ServiceOption,
} from '@/lib/cart';
import Link from 'next/link';
import { SECOND_KEY_PERCENT, offersSecondKey, secondKeyDiscount, secondNoun } from '@/lib/services';
import { SITE_CONFIG, WHATSAPP_URL } from '@/config/site.config';
import GuaranteeNotice from './GuaranteeNotice';
import { NOT_ORIGINAL } from '@/lib/partNumbers';
import styles from './ProductBuyBox.module.css';

/**
 * The note under the description depends on what the product is.
 *
 * A single hard-coded paragraph used to tell every visitor that "dit is alleen
 * een sleutelbehuizing en bevat geen interne elektronica, transponder of
 * batterij" — printed underneath complete remote keys, transponders and
 * circuit boards alike. On a complete key it is simply false, and it is the
 * one line that decides whether someone buys the part or not.
 */
const CATEGORY_NOTE: Record<string, string> = {
  behuizingen:
    'Dit is alleen een sleutelbehuizing en bevat geen interne elektronica, transponder of ' +
    'batterij. Zet de elektronica uit uw huidige afstandsbediening over in deze nieuwe ' +
    'behuizing voor een snelle reparatie.',
  printplaten:
    'Dit is alleen de printplaat (PCB). Behuizing en sleutelbaard zitten er niet bij; de ' +
    'plaat moet na montage op uw auto worden ingeleerd.',
  sleutelbaarden:
    'Dit is een ongefreesde sleutelbaard. Hij moet op uw slot worden gefreesd voordat ' +
    'hij past.',
  transponders:
    'Dit is een losse transponderchip zonder behuizing of afstandsbediening. De chip moet ' +
    'op uw auto worden ingeleerd.',
  noodsleutels:
    'Dit is een noodsleutel zonder elektronica: hij opent het portier, maar start de auto ' +
    'niet.',
  afstandsbedieningen:
    'Complete sleutel inclusief behuizing, elektronica en transponder. De sleutelbaard ' +
    'wordt op uw slot gefreesd en de sleutel wordt op uw auto ingeleerd.',
  'smart-keys':
    'Complete smart key inclusief elektronica en transponder. Moet op uw auto worden ' +
    'ingeleerd voordat hij werkt.',
  'universal-remotes':
    'Universele sleutel: hij wordt met een programmeertool (KeyDIY, Xhorse, Autel of IEA) ' +
    'op het gewenste voertuig gezet.',
};

/**
 * Parts that do nothing until they are programmed to the car. The full answer
 * sits in a closed accordion further down; someone who buys the part alone
 * has to read it before the button, not after the parcel arrives.
 */
const NEEDS_PROGRAMMING = new Set(['printplaten', 'transponders', 'afstandsbedieningen', 'smart-keys']);

const OPTIONS: [ServiceOption, string][] = [['cut_only', 'frezen op sleutelcode'], ['send_in', 'elektronica overzetten'], ['repair', 'repareren en overzetten'], ['mobile_tech', 'monteur aan huis']];

export default function ProductBuyBox({ title, subtitle, brand, price, oldPrice, description, category, inStock = true, stock = null, rating = 0, reviewCount = 0 }: { title: string, subtitle?: string, brand?: string, price: number, oldPrice: number, description?: string, needsProgramming?: boolean, category?: string, inStock?: boolean, stock?: number | null, rating?: number, reviewCount?: number }) {
  // Said before the button: someone who needs a cut key must know that we do it.
  const services = servicesFor(category);
  const options = OPTIONS.filter(([s]) => services.includes(s)).map(([s, label]) => `${label} (+ ${formatPrice(SERVICE_SURCHARGE[s])})`);
  const [openPanel, setOpenPanel] = useState<'description' | null>('description');

  const note = category ? CATEGORY_NOTE[category] : undefined;
  // A crossed-out price only when there genuinely is one to point at.
  const hasReference = oldPrice > price;
  const twoKeys = inStock && price > 0 && offersSecondKey(category, title, stock);
  const twoKeysSaved = secondKeyDiscount(category, price, 2);

  return (
    <div className={styles.box}>
      <div className={styles.head}>
        {brand && (
          <Link href={`/catalogus?manufacturer=${encodeURIComponent(brand)}`} className={styles.brand}>
            Alles van {brand}
          </Link>
        )}
        {reviewCount > 0 && (
          <a href="#reviews" className={styles.rating} aria-label={`${rating.toFixed(1).replace('.', ',')} van 5 sterren, ${reviewCount} reviews`}>
            <span className={styles.ratingStars} style={{ ['--fill' as string]: `${(rating / 5) * 100}%` }} aria-hidden="true">★★★★★</span>
            <span className={styles.ratingCount}>({reviewCount})</span>
          </a>
        )}
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>

      <div className={`${styles.stock} ${inStock ? '' : styles.soldOut}`}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
          {inStock ? <polyline points="20 6 9 17 4 12" /> : <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>}
        </svg>
        <span><DeliveryPromise inStock={inStock} services={options.length > 0} /></span>
      </div>

      <hr className={styles.rule} />


      <div className={styles.priceRow}>
        <span className={styles.price}>{formatPrice(price)}</span>
        {hasReference && <span className={styles.oldPrice}>{formatPrice(oldPrice)}</span>}
        <span className={styles.vat}>incl. btw</span>
      </div>

      {/* The crossed-out amount is today's price twice: what two separate keys cost. */}
      {twoKeys && (
        <button type="button" className={styles.set} onClick={() => window.dispatchEvent(new CustomEvent(BUY_EVENT, { detail: { second: true } }))}>
          <span className={styles.setTag}>−{SECOND_KEY_PERCENT}% op de 2e {secondNoun(category).one}</span>
          <span className={styles.setRow}>
            <span className={styles.setName}>2 {secondNoun(category).many}</span>
            <s>{formatPrice(price * 2)}</s>
            <b>{formatPrice(price * 2 - twoKeysSaved)}</b>
            <span className={styles.setSaved}>U bespaart {formatPrice(twoKeysSaved)}</span>
          </span>
          <span className={styles.setGo} aria-hidden="true">›</span>
        </button>
      )}

      {/* Offer and payment rows, the way the big shops list them under the price. Only real offers. */}
      <div className={styles.rows}>
        <div className={styles.row}>
          <svg className={styles.tag} width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.4 11.6 12.4 2.6A2 2 0 0 0 11 2H4a2 2 0 0 0-2 2v7c0 .5.2 1 .6 1.4l9 9a2 2 0 0 0 2.8 0l7-7a2 2 0 0 0 0-2.8ZM6.5 8a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z" /></svg>
          <span>
            {price >= FREE_SHIPPING_FROM
              ? <><b className={styles.benefit}>✓ Gratis verzending</b> bij deze bestelling</>
              : <>Nog <b className={styles.offer}>{formatPrice(FREE_SHIPPING_FROM - price)}</b> tot gratis verzending</>}
            {' '}<span className={styles.shipNote}>België: {formatPrice(SHIPPING_COST_BE)}, gratis vanaf {formatPrice(FREE_SHIPPING_FROM_BE)}.</span>
          </span>
        </div>
        <div className={styles.row}>
          <span className={styles.payLogos} aria-hidden="true">
            {PAYMENT_METHODS.flatMap((m) => LOGOS[m.id] ?? []).map((l) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={l.id} src={withBase(`/images/logos/${l.id}.svg`)} alt="" />
            ))}
          </span>
          <span>Veilig betalen met {PAYMENT_METHODS.map((m) => m.label).join(', ').replace(/, ([^,]*)$/, ' of $1')}</span>
        </div>
      </div>

      {category && NEEDS_PROGRAMMING.has(category) && (
        <p className={styles.notice}>
          Let op: dit artikel werkt pas nadat het op uw auto is ingeleerd (geprogrammeerd). Vragen? Wij helpen u gratis via WhatsApp.
        </p>
      )}

      <button id="buy-cta" type="button" className={styles.cta} disabled={!inStock} onClick={() => window.dispatchEvent(new CustomEvent(BUY_EVENT))}>
        {inStock ? 'In winkelmand' : 'Uitverkocht'}
      </button>
      <GoogleRating />
      {inStock && (
        <p className={styles.options}>
          {price >= FREE_SHIPPING_FROM
            ? <><b>Gratis verzending</b> in Nederland</>
            : <>+ <b>{formatPrice(SHIPPING_COST)}</b> verzending in NL · gratis vanaf {formatPrice(FREE_SHIPPING_FROM)}</>}
        </p>
      )}
      {inStock && options.length > 0 && (
        <p className={styles.options}>In de volgende stap kiest u: {options.join(', ')}. Niets is verplicht.</p>
      )}
      {inStock && (
        <a
          href={`${WHATSAPP_URL}?text=${encodeURIComponent(`Hallo, past dit op mijn auto? ${title}. Ik stuur een foto van mijn sleutel mee.`)}`}
          target="_blank" rel="noopener noreferrer" className={styles.askPhoto}
        >
          Twijfelt u? <b>App een foto van uw sleutel</b>
        </a>
      )}
      {!inStock && (
        <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className={styles.toCart}>
          Vraag via WhatsApp wanneer hij weer leverbaar is →
        </a>
      )}

      <div className={styles.panels}>
        <div className={styles.panel}>
          <button
            type="button"
            className={styles.panelToggle}
            onClick={() => setOpenPanel((c) => (c ? null : 'description'))}
            aria-expanded={openPanel === 'description'}
          >
            <h3 className={styles.panelTitle}>Beschrijving</h3>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={openPanel ? styles.chevronOpen : ''} aria-hidden="true">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
          <div hidden={openPanel !== 'description'} className={styles.panelBody}>
            {description ? (
              <div className="product-desc-cleaned" dangerouslySetInnerHTML={{ __html: description }} />
            ) : (
              <p>Geen beschrijving beschikbaar voor dit product.</p>
            )}
            {note && (
              <>
                <div className={styles.noteTitle}>Belangrijke informatie:</div>
                <p className={styles.noteText}>{note}</p>
              </>
            )}
          </div>
          {/* Outside the part that folds: on every product, also with the description closed. */}
          <p className={styles.origin}>{NOT_ORIGINAL}</p>
        </div>

        {/* Always visible: the reasons to buy from a small shop. Each one is in the terms. */}
        <div className={styles.panel}>
          <h3 className={styles.includesTitle}>Bij elke bestelling</h3>
          <ul className={styles.includes}>
            {ASSURANCES.filter(([label]) => !label.startsWith('Levertijd')).map(([label, path]) => (
              <li key={label}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d={path} /></svg>
                {label}
              </li>
            ))}
          </ul>
          <Link href="/verzending-en-retour#retour" className={styles.policyLink}>Verzending, retour en garantie</Link>
          <div><GuaranteeNotice /></div>
        </div>
      </div>

      <div className={styles.expert}>
        <div className={styles.expertFace}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={withBase("/autosleutel-bijmaken-utrecht-amsterdam-mobiel.webp")} alt="Berkan — expert autosleutels" width={64} height={64} />
          <span>Berkan</span>
        </div>
        <div>
          <h3 className={styles.h3}>Snel en gratis antwoord op je vragen</h3>
          <div className={styles.expertSub}>Expert hulp | Gevestigd in Nederland</div>
          <div className={styles.expertLinks}>
            <a href={`tel:${SITE_CONFIG.phoneTel}`}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" /></svg>
              {SITE_CONFIG.phone}
            </a>
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></svg>
              WhatsApp
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
