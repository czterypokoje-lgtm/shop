import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_CONFIG, WHATSAPP_URL } from '@/config/site.config';
import { withBase } from '@/lib/base';
import { SHIPPING_COST, FREE_SHIPPING_FROM, SHIPPING_COST_BE, FREE_SHIPPING_FROM_BE, formatPrice } from '@/lib/catalog';
import { SERVICE_SURCHARGE } from '@/lib/services';
import { getShopProducts } from '@/lib/shopCatalog';
import { slugify } from '@/lib/utils';
import AddToCartButton from '@/components/webshop/AddToCartButton';
import VideoShelf from '@/components/webshop/ExplainerVideo';
import s from './page.module.css';

/*
 * Broken key by post: a new housing and the transfer, bought in one go.
 *
 * Nothing new is sold here. The button puts the housing in the basket with the
 * existing service 'send_in', so price, checkout, mail and invoice are the ones
 * the product page uses. Both amounts stand next to the total, and the button
 * names the service: the customer chooses the pair, it is not added for him.
 */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: 'Autosleutel laten repareren per post | Autosleutel24' },
  description: 'Behuizing van uw autosleutel kapot? Bestel de nieuwe behuizing en laat ons de elektronica overzetten. U stuurt uw sleutel op, uw auto blijft thuis.',
  alternates: { canonical: `${SITE_CONFIG.domain}/reparatie` },
};

const FEE = SERVICE_SURCHARGE.send_in;

export default async function RepairPage({ searchParams }: { searchParams: Promise<{ merk?: string }> }) {
  const { merk } = await searchParams;
  // The category also holds loose covers, rubber pads and key heads; those are not a housing to move a key into.
  const housings = (await getShopProducts()).filter((p) => p.category === 'behuizingen' && p.inStock && p.buttons && p.price != null && p.price >= 5);

  const count = new Map<string, number>();
  for (const p of housings) for (const m of p.makes ?? []) count.set(m, (count.get(m) ?? 0) + 1);
  const makes = [...count.keys()].sort((a, b) => a.localeCompare(b, 'nl'));
  const make = makes.find((m) => slugify(m) === merk);
  const shown = make ? housings.filter((p) => p.makes?.includes(make)).sort((a, b) => a.price! - b.price!) : [];

  return (
    <div className={s.page}>
      <section className={s.hero}>
        <div className={s.wrap}>
          <nav className={s.crumbs} aria-label="Kruimelpad"><Link href="/">Webshop</Link> › <span>Sleutel laten repareren</span></nav>
          <h1>Autosleutel kapot? Wij zetten hem over in een nieuwe behuizing</h1>
          <p className={s.lead}>U bestelt de behuizing en de reparatie in één keer en stuurt uw sleutel op. Uw auto blijft gewoon thuis.</p>
          <ol className={s.steps}>
            <li><b>Kies uw behuizing</b>Zelfde vorm en evenveel knoppen als uw sleutel.</li>
            <li><b>Stuur uw sleutel op</b>Het adres krijgt u na uw bestelling per e-mail.</li>
            <li><b>Wij zetten alles over</b>Binnen twee werkdagen na ontvangst gaat hij terug.</li>
          </ol>
        </div>
      </section>

      <div className={s.wrap}>
        <section id="behuizing">
          <h2>{make ? `Behuizing en reparatie voor ${make}` : 'Wat is het merk van uw auto?'}</h2>
          <div className={s.makes}>
            {makes.map((m) => (
              <Link key={m} href={`/reparatie?merk=${slugify(m)}#behuizing`} className={m === make ? s.on : undefined} aria-current={m === make ? 'true' : undefined}>{m}</Link>
            ))}
          </div>

          {make && (
            <>
              <p className={s.note}>Vergelijk de foto met uw eigen sleutel: vorm, aantal knoppen en baard. Twijfelt u? <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">App ons een foto</a>, dan kijken wij mee voordat u bestelt.</p>
              <ul className={s.grid}>
                {shown.map((p) => (
                  <li key={p.slug} className={s.card}>
                    <Link href={`/product/${p.urlSlug}`} className={s.name}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.image || withBase('/images/product-placeholder.svg')} alt="" width={160} height={160} loading="lazy" />
                      {p.titleNl}
                    </Link>
                    <dl className={s.sum}>
                      <div><dt>Behuizing</dt><dd>{formatPrice(p.price)}</dd></div>
                      <div><dt>Elektronica overzetten</dt><dd>{formatPrice(FEE)}</dd></div>
                      <div className={s.total}><dt>Samen, incl. btw</dt><dd>{formatPrice(p.price! + FEE)}</dd></div>
                    </dl>
                    <AddToCartButton slug={p.slug} name={p.titleNl} price={p.price} service="send_in" label="Behuizing + reparatie bestellen" />
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className={s.note}>
            Verzending naar Nederland {formatPrice(SHIPPING_COST)}, gratis vanaf {formatPrice(FREE_SHIPPING_FROM)}. Naar België {formatPrice(SHIPPING_COST_BE)}, gratis vanaf {formatPrice(FREE_SHIPPING_FROM_BE)}. Het opsturen van uw oude sleutel betaalt u zelf.
          </p>
        </section>

        <section className={s.two}>
          <div>
            <h2>Dit lossen wij zo op</h2>
            <ul>
              <li>Gebarsten of gebroken behuizing</li>
              <li>Versleten of losse knoppen aan de buitenkant</li>
              <li>Klapsleutel die niet meer goed uitklapt</li>
            </ul>
            <p>Uw eigen elektronica en chip gaan mee naar de nieuwe behuizing. Werkten die nog, dan hoeft er niets opnieuw te worden ingeleerd.</p>
          </div>
          <div>
            <h2>Hiervoor eerst een foto</h2>
            <ul>
              <li>De sleutel reageert niet, ook niet met een nieuwe batterij</li>
              <li>Er is waterschade</li>
              <li>Uw sleutel staat er niet bij</li>
            </ul>
            <p>Een compleet nieuwe sleutel moet bij de auto worden ingeleerd. Dat kan niet per post.</p>
            <a className={s.wa} href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">App een foto van uw sleutel</a>
          </div>
        </section>

        <VideoShelf first="reparatie" style={{ marginTop: '2.5rem' }} />
      </div>
    </div>
  );
}
