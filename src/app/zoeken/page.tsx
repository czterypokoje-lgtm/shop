import { withBase } from '@/lib/base';
import type { Metadata } from 'next';
import TrackView from '@/components/webshop/TrackView';
import Link from 'next/link';
import QuoteRequest from '@/components/webshop/QuoteRequest';
import ProductCardList from '@/components/webshop/ProductCardList';
import { getShopProducts } from '@/lib/shopCatalog';
import { facetLabel, getProducts } from '@/lib/catalog';
import { otherOptions } from '@/lib/otherOptions';
import OtherOptions from '@/components/webshop/OtherOptions';
import { carInQuery, searchWithCorrection } from '@/lib/search';
import HeroSearch from '@/components/webshop/HeroSearch';
import { looksLikePlate } from '@/lib/plate';
import { WHATSAPP_URL } from '@/config/site.config';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Zoeken | Autosleutel24',
  // A search result page has nothing of its own to offer a search engine.
  robots: { index: false, follow: true },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; kenteken?: string }>;
}) {
  const { q, kenteken } = await searchParams;
  const query = (q ?? '').slice(0, 80);

  const products = await getShopProducts('public');
  const { hits, corrected } = query ? searchWithCorrection(products, query) : { hits: [], corrected: null };
  // The query names a car: below the hits, the keys the supplier lists for its make only.
  const car = hits.length ? carInQuery(products, query) : null;
  const others = car ? otherOptions(products, getProducts('public'), hits.map((h) => h.product), car) : [];

  return (
    <div style={{ background: '#f6f4eb', minHeight: '100vh', paddingBottom: '6rem', fontFamily: 'var(--font-main)' }}>
      {/* A search without results is a customer we are about to lose: its own event, to read what they wanted. */}
      {query && <TrackView event={hits.length ? 'search' : 'search_no_results'} tag={['page_type', 'search']} params={{ search_term: !hits.length && looksLikePlate(query) ? 'kenteken' : query, results: hits.length, corrected: corrected ?? undefined }} />}
      <div style={{ background: '#fff', padding: '1.5rem 0 2rem', borderBottom: '1px solid #e5e5e5' }}>
        <div style={{ maxWidth: 1600, width: 'calc(100% - 2rem)', margin: '0 auto' }}>
          <div style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '0.75rem' }}>
            <Link href="/" style={{ color: '#64748b', textDecoration: 'none' }}>
              Webshop
            </Link>{' '}
            / Zoeken
          </div>
          <h1 style={{ fontSize: '2rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
            {query ? `Zoekresultaten voor “${query}”` : kenteken ? 'Geen onderdelen gevonden bij dit kenteken' : 'Zoeken'}
          </h1>
          {query && (
            <p style={{ color: '#475569', marginTop: '0.5rem' }}>
              {hits.length === 0
                ? 'Geen resultaten.'
                : car && others.length
                  ? <>{hits.length} {hits.length === 1 ? 'resultaat' : 'resultaten'} voor de {car.make} {car.model} · <a href="#andere-opties" style={{ color: 'var(--shop-accent)', fontWeight: 600 }}>Andere opties ({others.length})</a></>
                : corrected
                  ? `Niets gevonden voor “${query}”. ${hits.length} ${hits.length === 1 ? 'resultaat' : 'resultaten'} voor “${corrected}”.`
                  : `${hits.length} ${hits.length === 1 ? 'resultaat' : 'resultaten'}`}
            </p>
          )}

        </div>
      </div>

      <div style={{ maxWidth: 1600, width: 'calc(100% - 2rem)', margin: '2rem auto 0' }}>
        {/* Nothing found: the car always leads somewhere, so ask for that first. */}
        {hits.length === 0 && <div style={{ maxWidth: 720, margin: '0 auto 1.25rem' }}><HeroSearch /></div>}
        {query && hits.length === 0 && (
          <div style={{ background: '#fff', border: '1px solid #e5e5e5', borderRadius: 12, padding: '2.5rem', textAlign: 'center' }}>
            <p style={{ fontSize: '1.05rem', color: '#0f172a', fontWeight: 600, margin: 0 }}>
              Niets gevonden voor “{query}”.
            </p>
            <p style={{ color: '#475569', marginTop: '0.75rem', lineHeight: 1.6 }}>
              Zoek op de artikelcode van uw sleutel (bijvoorbeeld <strong>JPR105E</strong>),
              op merk, of op het soort onderdeel. Weet u het niet zeker?{' '}
              <Link href="/contact" style={{ color: 'var(--shop-accent)' }}>
                Geef uw kenteken door
              </Link>{' '}
              — dan zoeken wij het voor u op.
            </p>
            <p style={{ marginTop: '1rem' }}>
              <a
                href={`${WHATSAPP_URL}?text=${encodeURIComponent(`Ik zoek: ${query}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ display: 'inline-block', background: '#15803d', color: '#fff', fontWeight: 700, padding: '0.75rem 1.5rem', borderRadius: 4, textDecoration: 'none' }}
              >
                Vraag het via WhatsApp
              </a>
            </p>
          </div>
        )}
        {query && hits.length === 0 && (
          <div style={{ maxWidth: 720, margin: '1.25rem auto 0' }}>
            <QuoteRequest title="Of vraag direct een prijs aan" />
          </div>
        )}

        {hits.length > 0 && (
          <div className="shop-catalog-list">
            {hits.map(({ product }) => (
              <ProductCardList
                key={product.slug}
                slug={product.slug}
                urlSlug={product.urlSlug}
                title={product.titleNl || product.title}
                subtitle={product.directAnswer}
                specs={product.specs}
                inStock={product.stockQuantity === null ? null : product.inStock}
                category={product.category ? facetLabel('category', product.category) : 'Onderdeel'}
                categorySlug={product.category} stock={product.stockQuantity}
                price={product.price}
                img={product.image || withBase('/images/product-placeholder.svg')}
              />
            ))}
          </div>
        )}
        {car && others.length > 0 && <div style={{ marginTop: '2.5rem' }}><OtherOptions items={others} make={car.make} model={car.model} /></div>}
      </div>
    </div>
  );
}
