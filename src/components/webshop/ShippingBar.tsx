'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatPrice, FREE_SHIPPING_FROM } from '@/lib/money';
import { readCart, CART_EVENT } from '@/lib/cart';

/**
 * The strip above the navigation.
 *
 * It used to be one sentence that never changed: "Gratis verzending vanaf
 * €25,00". True, and useless to the person it mattered most to — somebody with
 * €23,40 in the basket, who had to open the basket, read the shipping line,
 * work out the gap and then decide. A threshold only earns its keep if the
 * shop does that arithmetic for them, at the moment it is still worth acting
 * on.
 *
 * So it has three states:
 *
 *   empty    the promise, plainly — this is the first thing a new visitor reads
 *   short    the gap, as money, with a bar that fills — "nog €6,59 te gaan"
 *   reached  the reward, confirmed, so nobody pays postage out of doubt
 *
 * The totals come from /api/basket rather than from anything the browser kept,
 * because the basket deliberately stores no prices (src/lib/cart.ts). The bar
 * can therefore never promise free shipping the checkout would not give.
 *
 * It renders the plain promise during server rendering and until the first
 * answer arrives, so the strip never flashes empty and the markup a crawler
 * sees still states the offer.
 */

interface Basket {
  subtotal: number;
  remaining: number;
}

export default function ShippingBar() {
  const [basket, setBasket] = useState<Basket | null>(null);

  useEffect(() => {
    let alive = true;

    const price = async () => {
      const lines = readCart();
      if (!lines.length) {
        if (alive) setBasket(null);
        return;
      }
      try {
        const res = await fetch('/api/basket', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lines }),
        });
        const d = await res.json();
        if (alive && typeof d?.subtotal === 'number') setBasket({ subtotal: d.subtotal, remaining: d.remaining });
      } catch {
        /* The bar falls back to the plain promise — never an error in a header. */
      }
    };

    void price();
    window.addEventListener(CART_EVENT, price);
    return () => { alive = false; window.removeEventListener(CART_EVENT, price); };
  }, []);

  // Nothing in the basket, or nothing priced yet: state the offer.
  if (!basket || basket.subtotal <= 0) {
    return (
      <div className="shop-shipping-bar">
        <span className="shop-shipping-bar-inner">
          <ShipIcon />
          <span>Gratis verzending vanaf <b>{formatPrice(FREE_SHIPPING_FROM)}</b></span>
          <span className="shop-shipping-sep" aria-hidden="true">·</span>
          <span className="shop-shipping-quiet">14 dagen bedenktijd</span>
        </span>
      </div>
    );
  }

  const reached = basket.remaining <= 0;
  const pct = Math.min(100, Math.round((basket.subtotal / FREE_SHIPPING_FROM) * 100));

  return (
    <div className={`shop-shipping-bar${reached ? ' is-reached' : ' is-progress'}`}>
      <span className="shop-shipping-bar-inner">
        {reached ? (
          <>
            <CheckIcon />
            <span>Gelukt — <b>uw verzending is gratis</b></span>
          </>
        ) : (
          <>
            <ShipIcon />
            <span>
              Nog <b>{formatPrice(basket.remaining)}</b> en uw verzending is gratis
            </span>
            {/*
              Decorative: the sentence beside it already carries the number, so
              a screen reader that announced this too would read the same fact
              twice in a strip that sits above every page.
            */}
            <span className="shop-shipping-track" aria-hidden="true">
              <span className="shop-shipping-fill" style={{ width: `${pct}%` }} />
            </span>
            <Link href="/catalogus" className="shop-shipping-cta">Verder winkelen</Link>
          </>
        )}
      </span>
    </div>
  );
}

function ShipIcon() {
  return (
    <svg className="shop-shipping-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 3h15v13H1z" /><path d="M16 8h4l3 3v5h-7V8z" /><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg className="shop-shipping-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}
