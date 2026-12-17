import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_CONFIG, WHATSAPP_URL } from '@/config/site.config';
import { withBase } from '@/lib/base';
import { SHIPPING_COST_BE, FREE_SHIPPING_FROM_BE, formatPrice } from '@/lib/catalog';
import { REPAIR_VS_TRANSFER, SERVICE_SURCHARGE } from '@/lib/services';
import { getShopProducts } from '@/lib/shopCatalog';
import { slugify } from '@/lib/utils';
import RepairFunnel from './RepairFunnel';
import VideoShelf from '@/components/webshop/ExplainerVideo';
import s from './page.module.css';

/*
 * The landing page for a broken key (ads link here, with ?merk= for one make):
 * make, housing, cutting yes or no, total, basket.
 *
 * The order puts the housing in the basket with the service 'repair' (or
 * 'repair_and_cut'), the same choice the product page of a housing offers. Every
 * amount stands next to the total and the button names the service. Cutting is
 * never pre-ticked. The repair is a service, so it may not be in the Merchant
 * Center feed, not even bundled: only the housing is, at its own price.
 */
export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ merk?: string }> };

// The category also holds loose covers, rubber pads and key heads; those are not a housing to move a key into.
const getHousings = async () =>
  (await getShopProducts()).filter((p) => p.category === 'behuizingen' && p.inStock && p.buttons && p.price != null && p.price >= 5);

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { merk } = await searchParams;
  // The name comes from the catalogue, never from the address bar.
  const make = merk && (await getHousings()).flatMap((p) => p.makes ?? []).find((m) => slugify(m) === merk);
  return {
    title: { absolute: `${make ? `${make}-sleutel` : 'Autosleutel'} laten repareren per post | Autosleutel24` },
    description: `Behuizing of knop van uw ${make ? `${make}-sleutel` : 'autosleutel'} kapot? Kies de nieuwe behuizing, wij repareren uw sleutel voor ${formatPrice(SERVICE_SURCHARGE.repair)}. U stuurt uw sleutel op, uw auto blijft thuis.`,
    alternates: { canonical: `${SITE_CONFIG.domain}/reparatie` },
  };
}

export default async function RepairPage({ searchParams }: Props) {
  const { merk } = await searchParams;
  const housings = await getHousings();

  const count = new Map<string, number>();
  for (const p of housings) for (const m of p.makes ?? []) count.set(m, (count.get(m) ?? 0) + 1);
  const makes = [...count.keys()].sort((a, b) => a.localeCompare(b, 'nl'));
  const make = makes.find((m) => slugify(m) === merk);
  const shown = make ? housings.filter((p) => p.makes?.includes(make)).sort((a, b) => a.price! - b.price!) : [];

  // What the cheapest repair costs all in: the housing and the work, before the customer picks anything.
  const from = Math.min(...(make ? shown : housings).map((p) => p.price!)) + SERVICE_SURCHARGE.repair;

  const rating = SITE_CONFIG.rating.replace('.', ',');
  const photo = (make ? shown : housings).find((p) => p.image && p.cleanPhoto !== false && p.makes?.includes(make ?? 'Volkswagen'));

  return (
    <div className={s.page}>
      <section className={s.hero}>
        <div className={`${s.wrap} ${s.heroGrid}`}>
          <div>
            <nav className={s.crumbs} aria-label="Kruimelpad"><Link href="/">Webshop</Link> › <span>Sleutel laten repareren</span></nav>
            <h1>{make ? `${make}-sleutel kapot?` : 'Autosleutel kapot?'} Stuur hem op, wij repareren hem</h1>
            <p className={s.lead}>Gebroken behuizing of kapotte knoppen? Uw eigen elektronica gaat over in een nieuwe behuizing. Uw auto blijft gewoon thuis.</p>
            {Number.isFinite(from) && <p className={s.price}>Vanaf <b>{formatPrice(from)}</b> <span>inclusief nieuwe behuizing en btw</span></p>}
            <a className={s.cta} href={make ? '#stap-2' : '#behuizing'}>{make ? 'Kies uw behuizing' : 'Kies uw automerk'}</a>
            <ul className={s.proof}>
              <li><a href={SITE_CONFIG.social.google} target="_blank" rel="noopener noreferrer">★ {rating} op Google ({SITE_CONFIG.reviewCount} reviews)</a></li>
              <li>Gratis terug in Nederland</li>
              <li>Betaal met iDEAL of Bancontact</li>
            </ul>
          </div>
          {photo && (
            <figure className={s.photo}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.image!} alt={photo.titleNl} width={320} height={320} />
            </figure>
          )}
        </div>
      </section>

      <div className={s.wrap}>
        <section id="behuizing">
          <RepairFunnel
            makes={makes.map((name) => ({ name, slug: slugify(name) }))}
            make={make ? slugify(make) : ''}
            makeName={make ?? ''}
            items={shown.map((p) => ({ slug: p.slug, href: `/product/${p.urlSlug}`, name: p.titleNl, image: p.image || withBase('/images/product-placeholder.svg'), buttons: p.buttons!, price: p.price! }))}
            whatsapp={WHATSAPP_URL}
          />
        </section>

        <section>
          <h2>Zo werkt het</h2>
          <ol className={s.steps}>
            <li><b>Bestel behuizing en reparatie</b>In één keer. Het opstuuradres krijgt u per e-mail.</li>
            <li><b>Stuur uw sleutel op</b>Met een kopie van uw kentekenbewijs. Deze verzendkosten betaalt u zelf.</li>
            <li><b>Wij repareren en zetten over</b>Binnen twee werkdagen na ontvangst gaat hij terug.</li>
          </ol>
        </section>

        <section className={s.two}>
          <div>
            <h2>Dit lossen wij zo op</h2>
            <ul>
              <li>Gebarsten of gebroken behuizing</li>
              <li>Versleten, losse of kapotte knoppen</li>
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

        <section className={s.faq}>
          <h2>Veelgestelde vragen</h2>
          <details><summary>Moet mijn auto erbij zijn?</summary><p>Nee. Uw eigen elektronica en chip gaan mee naar de nieuwe behuizing. Werkten die nog, dan hoeft er niets opnieuw te worden ingeleerd.</p></details>
          <details><summary>Welke behuizing heb ik nodig?</summary><p>Vergelijk de foto met uw eigen sleutel: vorm, aantal knoppen en baard. Twijfelt u, <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">app ons dan een foto</a> voordat u bestelt.</p></details>
          <details><summary>Moet de sleutelbaard ook gefreesd worden?</summary><p>Alleen als u de nieuwe baard wilt gebruiken. Daarvoor hebben wij uw sleutelcode nodig, van uw security card of de dealer. Uit een kenteken alleen is die code niet te halen.</p></details>
          <details><summary>Kan het ook zonder reparatie?</summary><p>Ja, op de productpagina van de behuizing kunt u alleen laten overzetten ({formatPrice(SERVICE_SURCHARGE.send_in)}) of alleen de behuizing bestellen. {REPAIR_VS_TRANSFER}</p></details>
          <details><summary>Wat kost verzending?</summary><p>Binnen Nederland sturen wij uw gerepareerde sleutel gratis terug. Naar België {formatPrice(SHIPPING_COST_BE)}, gratis vanaf {formatPrice(FREE_SHIPPING_FROM_BE)}. Het opsturen van uw oude sleutel betaalt u zelf.</p></details>
        </section>

        <VideoShelf first="reparatie" style={{ marginTop: '2.5rem' }} />
      </div>
    </div>
  );
}
