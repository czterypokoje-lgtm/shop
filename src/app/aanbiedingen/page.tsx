import { withBase } from '@/lib/base';
import type { Metadata } from 'next';
import Link from 'next/link';
import ProductCardList from '@/components/webshop/ProductCardList';
import { shelfPrice } from '@/lib/catalog';
import { getShopProducts } from '@/lib/shopCatalog';

/**
 * Aanbiedingen.
 *
 * The webshop menu has linked here since it was written; the route did not
 * exist, so "Aanbiedingen" was a 404 in the main navigation.
 *
 * Listed here: articles whose price the office set by hand below what the margin
 * rule would have asked. That rule only picks the articles. Its outcome was never
 * charged to anyone, so it is not a former price and is not shown: a crossed-out
 * price or "afgeprijsd" needs our own lowest price of the 30 days before
 * (Besluit prijsaanduiding producten; owner's decision, December 2026: hide it).
 * price_history (supabase/0085) collects those prices.
 */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: 'Aanbiedingen — autosleutels en onderdelen | Autosleutel24' },
  description:
    'Een selectie autosleutels, behuizingen en printplaten uit onze webshop. Alle prijzen incl. btw.',
};

export default async function OffersPage() {
  const products = await getShopProducts('public');

  const offers = products
    .map((product) => {
      const normal = shelfPrice(product.costPrice, product.marketPrice);
      const discount =
        product.priceIsManual && product.price != null && normal != null && product.price < normal
          ? normal - product.price
          : 0;
      return { product, normal, discount };
    })
    .filter((o) => o.discount > 0)
    .sort((a, b) => b.discount / (b.normal ?? 1) - a.discount / (a.normal ?? 1));

  return (
    <div style={{ background: '#f6f4eb', minHeight: '100vh', paddingBottom: '6rem', fontFamily: 'var(--font-main)' }}>
      <div style={{ background: '#fff', padding: '1.5rem 0 2rem', borderBottom: '1px solid #e5e5e5' }}>
        <div style={{ maxWidth: 1600, width: 'calc(100% - 2rem)', margin: '0 auto' }}>
          <div style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '0.75rem' }}>
            <Link href="/" style={{ color: '#64748b', textDecoration: 'none' }}>Webshop</Link>
            {' / Aanbiedingen'}
          </div>
          <h1 style={{ fontSize: '2rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>Aanbiedingen</h1>
          <p style={{ color: '#475569', marginTop: '0.5rem', maxWidth: '62ch', lineHeight: 1.6 }}>
            {offers.length > 0
              ? `Een selectie van ${offers.length} ${offers.length === 1 ? 'artikel' : 'artikelen'} uit onze webshop. Alle prijzen zijn inclusief btw.`
              : 'Op dit moment staan hier geen artikelen.'}
          </p>
        </div>
      </div>

      <div style={{ maxWidth: 1600, width: 'calc(100% - 2rem)', margin: '2rem auto 0' }}>
        {offers.length === 0 ? (
          <div style={{ background: '#fff', border: '1px solid #e5e5e5', borderRadius: 12, padding: '2.5rem' }}>
            <p style={{ fontSize: '1.05rem', color: '#0f172a', fontWeight: 600, margin: 0 }}>
              Er lopen nu geen acties.
            </p>
            <p style={{ color: '#475569', marginTop: '0.75rem', lineHeight: 1.6 }}>
              Bekijk in de tussentijd de{' '}
              <Link href="/catalogus" style={{ color: 'var(--shop-accent)' }}>volledige catalogus</Link>,
              of geef uw kenteken door — dan zoeken wij de juiste sleutel voor u op.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {offers.map(({ product }) => (
              <ProductCardList
                key={product.slug}
                slug={product.slug}
                urlSlug={product.urlSlug}
                title={product.titleNl}
                subtitle={product.directAnswer}
                specs={product.specs}
                inStock={product.stockQuantity === null ? null : product.inStock}
                category={product.category ?? 'Onderdeel'}
                categorySlug={product.category} stock={product.stockQuantity}
                price={product.price}
                img={product.image || withBase('/images/product-placeholder.svg')}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
