'use client';
import React, { useEffect, useState } from 'react';
import { formatPrice, FREE_SHIPPING_FROM, SHIPPING_COST } from '@/lib/money';
import { BUY_EVENT } from '@/lib/cart';

/**
 * The compact buy bar that follows you down the page.
 *
 * On a phone the price and the button scroll out of view after the first
 * screen, and everything below — specifications, fitment, what is in the box —
 * is exactly the reading a customer does before deciding. Every large shop
 * keeps a thumbnail, the price and one button in reach for that reason; ours
 * had nothing, so buying meant scrolling back to the top.
 *
 * It is there whenever the real button is not on a phone screen, so the two
 * are never on screen together.
 */
export default function StickyBuyBar({
  title,
  image,
  price,
  inStock = true,
  watchId = 'buy-cta',
}: {
  title: string;
  image: string;
  price: number | null;
  inStock?: boolean;
  /** The element whose visibility decides whether this bar is shown. */
  watchId?: string;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const target = document.getElementById(watchId);
    if (!target) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        // On a phone the real button sits two screens down, so the bar is there
        // from the start. On a desktop only once the button has scrolled away.
        setVisible(!entry.isIntersecting && (entry.boundingClientRect.top < 0 || window.innerWidth <= 900));
      },
      { threshold: 0 }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [watchId]);

  if (price == null) return null;

  return (
    <div className={`shop-sticky-buy${visible ? ' is-visible' : ''}`} aria-hidden={!visible}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} alt="" className="shop-sticky-buy-img" />

      <div className="shop-sticky-buy-text">
        <span className="shop-sticky-buy-title">{title}</span>
        <span className="shop-sticky-buy-usps">
          <span>{price >= FREE_SHIPPING_FROM ? <>✓ <b>Gratis</b> verzending in NL</> : <>+ {formatPrice(SHIPPING_COST)} verzending · gratis vanaf {formatPrice(FREE_SHIPPING_FROM)}</>}</span>
          <span>✓ Vóór 17:00 besteld, vandaag verzonden</span>
          <span>✓ 14 dagen bedenktijd</span>
          <span>✓ Gratis advies via WhatsApp</span>
        </span>
        <span className="shop-sticky-buy-price">{formatPrice(price)}</span>
      </div>

      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent(BUY_EVENT))}
        disabled={!inStock}
        className="shop-sticky-buy-btn"
        tabIndex={visible ? 0 : -1}
      >
        {inStock ? 'In winkelmand' : 'Uitverkocht'}
      </button>
    </div>
  );
}
