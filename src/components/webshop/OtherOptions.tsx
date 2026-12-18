import React from 'react';
import Link from 'next/link';
import ProductCardList from '@/components/webshop/ProductCardList';
import { OptionBadge } from '@/components/webshop/YourCar';
import { withBase } from '@/lib/base';
import { facetLabel } from '@/lib/catalog';
import type { Why } from '@/lib/otherOptions';
import type { ShopProduct } from '@/lib/shopCatalog';
import { slugify } from '@/lib/utils';

const MAX = 24;

/** Under the parts for one car: what else could be it, each with the reason it is there. */
export default function OtherOptions({ items, make, model }: { items: { product: ShopProduct; why: Why }[]; make: string; model: string }) {
  if (!items.length) return null;
  return (
    <section id="andere-opties" style={{ scrollMarginTop: '8rem' }}>
      <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a', marginBottom: '.35rem' }}>Andere opties voor uw {make}</h2>
      <p style={{ color: '#475569', marginBottom: '1rem', maxWidth: '62ch' }}>
        Nog niet bevestigd voor uw auto. Vergelijk de sleutelbaard en de vorm met uw eigen sleutel, of app ons een foto: wij kijken het gratis voor u na.
      </p>
      <div className="shop-catalog-list">
        {items.slice(0, MAX).map(({ product: p, why }) => (
          <ProductCardList
            key={p.slug}
            slug={p.slug}
            urlSlug={p.urlSlug}
            title={p.titleNl || p.title}
            subtitle={p.directAnswer}
            specs={p.specs}
            category={p.category ? facetLabel('category', p.category) : 'Onderdeel'}
            categorySlug={p.category} stock={p.stockQuantity}
            price={p.price}
            img={p.image || withBase('/images/product-placeholder.svg')}
            fit={<OptionBadge why={why} make={make} model={model} />}
          />
        ))}
      </div>
      <p style={{ marginTop: '1.25rem' }}>
        <Link href={`/merk/${slugify(make)}`} prefetch={false} style={{ color: 'var(--shop-accent)', fontWeight: 700 }}>Alles voor {make} bekijken →</Link>
      </p>
    </section>
  );
}
