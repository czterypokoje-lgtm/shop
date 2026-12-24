'use client';

import React, { useCallback, useEffect } from 'react';
import Link from 'next/link';
import styles from './CartView.module.css';
import DeliveryPromise from './DeliveryPromise';
import { shipWait } from '@/lib/services';
import {
  pruneCart, clampCart, setQuantity, removeLine, priceCart,
  SERVICE_LABEL, SECOND_KEY_PERCENT, onlyLoose, LOOSE_REFUSAL, type ServiceOption,
} from '@/lib/cart';
import { useCart } from '@/lib/useCart';
import type { CartProduct } from '@/lib/shopCatalog';
import { formatPrice, FREE_SHIPPING_FROM } from '@/lib/money';
import { track, tagSession } from '@/lib/track';
import TradeNote from './TradeNote';
import GuaranteeNotice from './GuaranteeNotice';

/**
 * Basket contents.
 *
 * The catalogue is passed in from the server as a slim lookup rather than
 * imported here, so the 2 MB catalogue never reaches the browser bundle.
 */

export default function CartView({ products, onCheckout, onContinue }: {
  products: CartProduct[];
  /** In the side panel: the next step and the way back are on the same page. */
  onCheckout?: () => void;
  onContinue?: () => void;
}) {
  const lines = useCart();

  // Lines for products that are gone would count in the badge but never show here.
  useEffect(() => pruneCart((slug) => products.some((x) => x.slug === slug && x.price != null)), [products]);
  // Never more in the basket than there is: the order API would refuse it at the very last step.
  useEffect(() => clampCart((slug) => products.find((x) => x.slug === slug)?.stock), [products, lines]);

  const lookup = useCallback(
    (slug: string) => {
      const p = products.find((x) => x.slug === slug);
      return p
        ? { titleNl: p.titleNl, price: p.price, image: p.image, category: p.category, trade: p.trade }
        : undefined;
    },
    [products]
  );

  const totals = priceCart(lines, lookup);
  const shown = totals.lines.length;
  useEffect(() => {
    if (shown) { track('view_cart', { value: totals.totalInc, items: totals.lines.map((l) => ({ item_id: l.slug, item_name: l.title, item_variant: l.service, quantity: l.quantity, price: Math.round((l.lineTotal / l.quantity) * 100) / 100 })) }); tagSession('step', 'cart'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  if (!totals.lines.length) {
    return (
      <div className={styles.empty}>
        <p className={styles.emptyTitle}>Uw winkelmand is leeg</p>
        <p className={styles.emptyText}>Zoek het onderdeel dat op uw auto past — filter op automerk of zoek op artikelcode.</p>
        <Link href="/catalogus" className={styles.primary}>Naar de catalogus</Link>
      </div>
    );
  }

  const stockInfo = (slug: string) => products.find((x) => x.slug === slug);
  const soldOut = (slug: string) => { const p = stockInfo(slug); return !!p && (!p.inStock || p.stock === 0); };
  /** How many of this line may be chosen: the stock, minus what other lines of the same product hold. */
  const maxFor = (slug: string, service: string, quantity: number) => {
    const stock = stockInfo(slug)?.stock;
    if (stock == null) return Math.max(quantity, 10);
    const others = totals.lines.filter((x) => x.slug === slug && x.service !== service).reduce((n, x) => n + x.quantity, 0);
    return Math.max(quantity, Math.min(10, stock - others));
  };
  const looseAlone = onlyLoose(totals.lines);
  const blocked = looseAlone || totals.lines.some((l) => soldOut(l.slug));

  const toGo = Math.max(0, FREE_SHIPPING_FROM - totals.subtotalInc);
  const progress = Math.min(100, Math.round((totals.subtotalInc / FREE_SHIPPING_FROM) * 100));

  return (
    <div className={styles.grid}>
      <ul className={styles.lines}>
        {totals.lines.map((l) => (
          <li key={`${l.slug}-${l.service}`} className={styles.line}>
            <div className={styles.thumb}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {l.image && <img src={l.image} alt="" width={78} height={78} />}
            </div>

            <div className={styles.body}>
              <Link href={`/product/${l.slug}`} className={styles.name}>{l.title}</Link>
              <div className={styles.service}>
                {SERVICE_LABEL[l.service]}
                {l.serviceSurcharge > 0 && ` — ${formatPrice(l.serviceSurcharge)}`}
              </div>

              {l.discount > 0 && <div className={styles.saved}>{SECOND_KEY_PERCENT}% korting op de tweede: − {formatPrice(l.discount)}</div>}

              {l.requiresProgramming && l.service === 'product_only' && (
                <div className={styles.warn}>
                  Let op: deze sleutel moet nog op uw auto worden ingeleerd. Zonder inleren opent en
                  start hij de auto niet.{' '}
                  <Link href={`/product/${l.slug}`}>Laat het ons doen</Link>
                </div>
              )}

              {soldOut(l.slug) && (
                <div className={styles.warn} role="alert">
                  Dit artikel is niet meer op voorraad. Verwijder het om af te rekenen.
                </div>
              )}

              <div className={styles.controls}>
                <label>
                  Aantal{' '}
                  <select
                    value={l.quantity}
                    onChange={(e) => setQuantity(l.slug, l.service as ServiceOption, Number(e.target.value))}
                  >
                    {Array.from({ length: maxFor(l.slug, l.service, l.quantity) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
                {stockInfo(l.slug)?.stock != null && !soldOut(l.slug) && maxFor(l.slug, l.service, l.quantity) < 10 && l.quantity >= maxFor(l.slug, l.service, l.quantity) && (
                  <span>Nog {stockInfo(l.slug)!.stock} op voorraad</span>
                )}
                <button type="button" className={styles.remove} onClick={() => removeLine(l.slug, l.service as ServiceOption)}>
                  Verwijderen
                </button>
              </div>
            </div>

            <div className={styles.lineTotal}>{formatPrice(l.lineTotal)}</div>
          </li>
        ))}
      </ul>

      <aside className={styles.summary}>
        <h2 className={styles.h2}>Overzicht</h2>

        <div className={styles.freeShip}>
          <div className={styles.bar} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Voortgang gratis verzending">
            <span style={{ width: `${progress}%` }} />
          </div>
          <p>{toGo > 0 ? <>Nog <strong>{formatPrice(toGo)}</strong> tot gratis verzending in Nederland</> : <strong>U krijgt gratis verzending in Nederland</strong>}</p>
        </div>

        <TradeNote totals={totals} />

        <dl className={styles.totals}>
          <div><dt>Subtotaal</dt><dd>{formatPrice(totals.subtotalInc)}</dd></div>
          <div><dt>Verzending</dt><dd>{totals.shipping === 0 ? 'Gratis' : formatPrice(totals.shipping)}</dd></div>
          <div className={styles.grand}><dt>Totaal</dt><dd>{formatPrice(totals.totalInc)}</dd></div>
          {totals.discountInc > 0 && <div className={styles.saved}><dt>U bespaart</dt><dd>{formatPrice(totals.discountInc)}</dd></div>}
          <div className={styles.vat}><dt>waarvan btw (21%)</dt><dd>{formatPrice(totals.totalVat)}</dd></div>
        </dl>
        {/* The delivery date, where the customer decides whether to go on. The same calculation as on the product page. */}
        <p className={styles.delivery}><DeliveryPromise inStock={!blocked} wait={shipWait(totals.lines.map((l) => l.service))} /></p>

        <GuaranteeNotice />
        {blocked
          ? <p role="alert">{looseAlone ? LOOSE_REFUSAL : 'Verwijder het artikel dat niet meer op voorraad is om af te rekenen.'}</p>
          : onCheckout
            ? <button type="button" className={styles.primary} onClick={onCheckout}>Afrekenen</button>
            : <Link href="/afrekenen" className={styles.primary}>Afrekenen</Link>}
        {onContinue
          ? <button type="button" className={styles.secondary} onClick={onContinue}>Verder winkelen</button>
          : <Link href="/catalogus" className={styles.secondary}>Verder winkelen</Link>}
      </aside>
    </div>
  );
}
