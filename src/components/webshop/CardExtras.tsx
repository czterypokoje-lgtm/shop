import { ratingSummaries } from '@/lib/reviews';
import { FREE_SHIPPING_FROM, formatPrice } from '@/lib/money';
import s from './CardExtras.module.css';

/*
 * The buy block under a product card: rating, price, and whether this item
 * ships free. Every line is a fact from the catalogue, and nothing is shown
 * that is not true for this item.
 *
 * It used to carry three more things — the fitting service as an add-on
 * price, a payment-methods reassurance, and a free-advice link to WhatsApp —
 * and each of them cost more than it earned on a grid of twenty tiles. The
 * reasoning is written where each one was. They all still exist on the
 * product page, which is where somebody has stopped to decide.
 */

export async function CardBuyBlock({
  slug,
  title,
  price,
  oldPrice = null,
}: {
  slug?: string;
  title: string;
  price: number | null;
  oldPrice?: number | null;
  /* Still accepted so callers need no edit; the block no longer varies by
     category now that the service add-on has moved to the product page. */
  category?: string | null;
}) {
  const rating = slug ? (await ratingSummaries()).get(slug) : undefined;
  const onSale = price != null && oldPrice != null && oldPrice > price;
  const free = price != null && price >= FREE_SHIPPING_FROM;

  return (
    <div className={s.block}>
      {rating && (
        <div className={s.rating} aria-label={`${rating.avg.toFixed(1).replace('.', ',')} van 5 sterren, ${rating.count} reviews`}>
          <span className={s.stars} style={{ ['--fill' as string]: `${(rating.avg / 5) * 100}%` }} aria-hidden="true">★★★★★</span>
          <span className={s.count}>({rating.count})</span>
        </div>
      )}

      <div className={s.priceRow}>
        <span className={onSale ? s.priceSale : s.price}>{formatPrice(price)}</span>
        {onSale && <s className={s.was}>{formatPrice(oldPrice)}</s>}
        {onSale && <span className={s.save}>BESPAAR {formatPrice(oldPrice! - price!)}</span>}
      </div>

      {/*
        * The fitting service is NOT shown here any more.
        *
        * It printed "+ Monteur aan huis €169,00" under every price in the
        * grid, so a €44,95 Chrysler remote carried €44,95 and €169,00
        * together. The largest, last figure on a tile is the one a customer
        * remembers, and scrolling twenty of them the catalogue read as though
        * everything in it cost €169 — which is four times what most of it
        * costs. The upsell is a good upsell on the wrong page: it belongs on
        * the product page, after the customer has chosen the part, where
        * ProductBuyBox offers it as a real choice with the total recalculated.
        */}

      <div className={s.offer}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.4 11.6 12.4 2.6A2 2 0 0 0 11 2H4a2 2 0 0 0-2 2v7c0 .5.2 1 .6 1.4l9 9a2 2 0 0 0 2.8 0l7-7a2 2 0 0 0 0-2.8ZM6.5 8a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z" /></svg>
        <span>
          <b>GRATIS VERZENDING</b> {free ? <>bij dit artikel</> : <>vanaf {formatPrice(FREE_SHIPPING_FROM)}</>}
        </span>
      </div>

      {/*
        * "Veilig betalen met iDEAL, PayPal of creditcard" used to repeat here,
        * on every tile. Twenty-four identical reassurances in one grid stop
        * reading as reassurance and start reading as filler, and on a phone
        * they pushed the button below the fold. The payment icons are in the
        * footer of every page, and on the product page where the decision is
        * actually made.
        */}

      {/*
        * The free-advice link is NOT on the tile any more.
        *
        * It sat beside "In winkelmand" on every card — 46 WhatsApp links on
        * the home page alone. On a page whose job is to sell a €56 part, a
        * free human next to the buy button wins, every time: the sale becomes
        * a conversation somebody answers at 21:40, and it can only end in a
        * call-out for the quarter of the country inside the service area.
        *
        * Advice is still one tap away everywhere it should be — the header's
        * "Bel of app ons", the hero, the /advies page, and the product page,
        * where a customer who is actually unsure has stopped to read. One
        * route per page instead of one per tile.
        */}

    </div>
  );
}
