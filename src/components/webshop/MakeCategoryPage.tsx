import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import ProductCard from '@/components/webshop/ProductCard';
import HeroSearch from '@/components/webshop/HeroSearch';
import { facetLabel } from '@/lib/catalog';
import { formatPrice, FREE_SHIPPING_FROM } from '@/lib/money';
import { SERVICE_SURCHARGE } from '@/lib/services';
import { getShopProducts } from '@/lib/shopCatalog';
import { modelPages } from '@/lib/models';
import { isConsumerProduct } from '@/lib/focus';
import { bladeOf, makeFallback, makePages, type MakeCategory } from '@/lib/makeCategory';
import { BRAND_COPY } from '@/content/shopCopy';
import { withBase } from '@/lib/base';
import { SITE_CONFIG } from '@/config/site.config';
import s from '@/app/merk/[merk]/[model]/ModelPage.module.css';

/*
 * One make, one range ("sleutelbehuizing BMW"). Everything that differs per
 * make — how many, which buttons, blades, batteries, models, prices — is read
 * from the articles themselves, so no two pages say the same and none of them
 * promises a thing we do not sell.
 */

const WORD = { behuizingen: 'behuizing', afstandsbedieningen: 'afstandsbediening' } as const;
const and = (xs: (string | number)[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} en ${xs[xs.length - 1]}`);

/** Values by how many articles carry them, most first. */
const tally = (xs: (string | null | undefined)[]) => {
  const n = new Map<string, number>();
  for (const x of xs) if (x) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([v]) => v);
};

async function load(merk: string, category: MakeCategory) {
  const all = await getShopProducts();
  const page = makePages(all, category).find((m) => m.makeSlug === merk);
  if (!page) return null;
  const { products } = page;
  // A loose rubber pad is not what a housing costs.
  const whole = products.filter((p) => p.buttons);
  const prices = (whole.length ? whole : products).map((p) => p.price!);
  return {
    ...page,
    from: Math.min(...prices),
    to: Math.max(...prices),
    buttons: [...new Set(products.map((p) => p.buttons).filter((b): b is number => Boolean(b)))].sort((a, b) => a - b),
    blades: tally(products.map(bladeOf)).slice(0, 6),
    freqs: tally(products.map((p) => p.frequency)).slice(0, 4),
    // The supplier writes "PCF 7945A / ID46 Crypto" five ways; only the chip names count.
    chips: tally(products.flatMap((p) => [...new Set((p.chip?.match(/\b(?:ID ?\d{2}|PCF ?\d{4}[A-Z]?)\b/g) ?? []).map((c) => c.replace(' ', '')))])).slice(0, 5),
    batteries: tally(products.map((p) => p.battery?.toUpperCase())).slice(0, 4),
    models: modelPages(all.filter(isConsumerProduct)).filter((m) => m.makeSlug === merk && m.products.some((p) => p.category === category)),
  };
}

export async function makeCategoryMetadata(merk: string, category: MakeCategory): Promise<Metadata> {
  const d = await load(merk, category);
  if (!d) return {};
  const what = category === 'behuizingen' ? 'Sleutelbehuizing' : 'Autosleutel met afstandsbediening';
  const facts = [
    d.buttons.length ? `met ${and(d.buttons)} knoppen` : '',
    d.blades.length ? `baard ${d.blades.slice(0, 3).join(', ')}` : '',
  ].filter(Boolean).join(', ');
  return {
    title: `${what} ${d.make} kopen`,
    description: `${d.products.length} ${category} voor ${d.make}${facts ? ` ${facts}` : ''}, vanaf ${formatPrice(d.from)}. ${category === 'behuizingen' ? `Zelf overzetten, of wij doen het voor ${formatPrice(SERVICE_SURCHARGE.send_in)}.` : 'Zoek op kenteken welke past.'}`,
    alternates: { canonical: `${SITE_CONFIG.domain}/merk/${d.makeSlug}/${category}` },
  };
}

export default async function MakeCategoryPage({ merk, category }: { merk: string; category: MakeCategory }) {
  const d = await load(merk, category);
  if (!d) {
    // Stock comes and goes: a make that drops under the minimum still has its articles, as a filter.
    const to = makeFallback(merk, category);
    if (to) redirect(to);
    notFound();
  }
  const { make, makeSlug, products, buttons, blades, freqs, chips, batteries, models } = d;
  const word = WORD[category];
  const housing = category === 'behuizingen';
  const range = d.from === d.to ? formatPrice(d.from) : `${formatPrice(d.from)} tot ${formatPrice(d.to)}`;

  const groups = [
    ...buttons
      .map((n) => ({ id: `knoppen-${n}`, label: n === 1 ? '1 knop' : `${n} knoppen`, list: products.filter((p) => p.buttons === n) }))
      .sort((a, b) => b.list.length - a.list.length),
    { id: 'overig', label: 'Overige', list: products.filter((p) => !p.buttons) },
  ].filter((g) => g.list.length);

  const faq = [
    {
      q: `Welke ${word} past op mijn ${make}?`,
      a: `Vergelijk met uw huidige sleutel: het aantal knoppen${buttons.length > 1 ? ` (wij hebben ${and(buttons)})` : ''}, de vorm en de sleutelbaard${housing ? '' : ', de frequentie en de transponder'}. Twijfelt u? Stuur een foto van uw sleutel via WhatsApp, dan zoeken wij het voor u op.`,
    },
    ...(blades.length ? [{ q: `Welke sleutelbaard hebben ${make}-sleutels?`, a: `In dit assortiment vooral ${and(blades)}. Welke uw auto heeft, hangt af van model en bouwjaar.` }] : []),
    ...(!housing && freqs.length ? [{ q: `Op welke frequentie werkt een ${make}-afstandsbediening?`, a: `${freqs.join(' of ')}, afhankelijk van model en bouwjaar. Neem dezelfde frequentie als uw huidige sleutel.` }] : []),
    ...(!housing && chips.length ? [{ q: `Welke transponder zit in een ${make}-sleutel?`, a: `Onder meer ${and(chips)}. De transponder moet aan de auto worden ingeleerd voordat die start.` }] : []),
    ...(batteries.length ? [{ q: `Welke batterij hoort bij een ${make}-${word}?`, a: `${and(batteries)}, afhankelijk van het type.${housing ? ' De batterij zit niet bij de behuizing.' : ''} Het type staat op uw oude batterij.` }] : []),
    housing
      ? { q: `Moet mijn ${make} opnieuw worden ingeleerd?`, a: 'Nee, zolang u de elektronica en de transponder uit uw oude sleutel overzet in de nieuwe behuizing.' }
      : { q: `Moet een nieuwe ${make}-sleutel worden ingeleerd?`, a: `Ja. De baard wordt op uw slot gefreesd en de sleutel aan uw auto ingeleerd. Onze monteur doet dat in Nederland bij u aan huis voor ${formatPrice(SERVICE_SURCHARGE.mobile_tech)}.` },
    {
      q: `Wat kost een ${word} voor een ${make}?`,
      a: `Van ${range} inclusief btw.${housing ? ` Overzetten door ons kost ${formatPrice(SERVICE_SURCHARGE.send_in)}, een volledige reparatie ${formatPrice(SERVICE_SURCHARGE.repair)}. Het opsturen van uw oude sleutel betaalt u zelf.` : ''} In Nederland gratis verzending vanaf ${formatPrice(FREE_SHIPPING_FROM)}.`,
    },
  ];

  const base = SITE_CONFIG.domain;
  const url = `${base}/merk/${makeSlug}/${category}`;
  const label = facetLabel('category', category);
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Webshop', item: base },
        { '@type': 'ListItem', position: 2, name: make, item: `${base}/merk/${makeSlug}` },
        { '@type': 'ListItem', position: 3, name: label, item: url },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `${label} voor ${make}`,
      itemListElement: products.slice(0, 30).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${base}/product/${p.urlSlug}`, name: p.titleNl })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    },
  ];

  return (
    <div className={s.page}>
      {jsonLd.map((x, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(x) }} />)}

      <section className={s.hero}>
        <div className={s.wrap}>
          <nav className={s.crumbs} aria-label="Kruimelpad">
            <Link href="/">Webshop</Link> › <Link href={`/merk/${makeSlug}`} prefetch={false}>{make}</Link> › <span>{label}</span>
          </nav>
          <div className={s.heroGrid}>
            <div>
              <h1>{housing ? `Sleutelbehuizing voor uw ${make}` : `${make}-sleutel met afstandsbediening`}</h1>
              <p className={s.lead}>
                {products.length} {category} voor {make}, vanaf <b>{formatPrice(d.from)}</b>.{' '}
                {housing
                  ? 'Uw eigen elektronica en chip gaan over in de nieuwe behuizing, dus uw auto hoeft niet opnieuw te worden ingeleerd.'
                  : 'Een complete sleutel met behuizing, elektronica en baard, voor als uw sleutel kwijt of defect is.'}
              </p>
              <ul className={s.facts}>
                {buttons.length > 0 && <li><span>Knoppen</span>{buttons.join(' · ')}</li>}
                {blades.length > 0 && <li><span>Sleutelbaard</span>{blades.join(' · ')}</li>}
                {!housing && freqs.length > 0 && <li><span>Frequentie</span>{freqs.join(' · ')}</li>}
                {!housing && chips.length > 0 && <li><span>Transponder</span>{chips.join(' · ')}</li>}
                {batteries.length > 0 && <li><span>Batterij</span>{batteries.join(' · ')}</li>}
              </ul>
            </div>
            <HeroSearch category={category} />
          </div>
        </div>
      </section>

      <div className={s.wrap}>
        {groups.length > 1 && (
          <nav className={s.jump} aria-label="Aantal knoppen">
            {groups.map((g) => <a key={g.id} href={`#${g.id}`}>{g.label} <span>{g.list.length}</span></a>)}
          </nav>
        )}

        {housing && (
          <p className={s.repair}>
            <span><b>Liever niet zelf overzetten?</b> Stuur uw {make}-sleutel op, wij repareren hem voor {formatPrice(SERVICE_SURCHARGE.repair)} + de behuizing.</span>
            <Link href={`/reparatie?merk=${makeSlug}`}>Laat uw sleutel repareren</Link>
          </p>
        )}

        {groups.map((g) => (
          <section key={g.id} id={g.id} className={s.group}>
            <h2>{g.id === 'overig' ? `Overige ${category} voor ${make}` : `${make}-${word} met ${g.label}`}</h2>
            <div className={s.grid}>
              {g.list.map((p) => (
                <ProductCard
                  key={p.id}
                  slug={p.slug}
                  urlSlug={p.urlSlug}
                  title={p.titleNl}
                  category={label}
                  categorySlug={p.category} stock={p.stockQuantity}
                  price={formatPrice(p.price)}
                  amount={p.price}
                  img={p.image ?? withBase('/images/product-placeholder.svg')}
                  inStock={p.inStock}
                />
              ))}
            </div>
          </section>
        ))}

        {models.length > 0 && (
          <section className={s.group}>
            <h2>Zoek op uw {make}-model</h2>
            <nav className={s.jump} aria-label={`Modellen van ${make}`}>
              {models.map((m) => <Link key={m.modelSlug} href={`/merk/${makeSlug}/${m.modelSlug}`}>{m.model}</Link>)}
            </nav>
          </section>
        )}

        <section className={s.faq}>
          <h2>Veelgestelde vragen over de {make}-{word}</h2>
          {BRAND_COPY[make] && <p>{BRAND_COPY[make].sections[0].p}</p>}
          {faq.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </section>

        <p className={s.back}><Link href={`/merk/${makeSlug}`} prefetch={false}>← Alles voor {make}</Link> · <Link href={`/categorie/${category}`}>{label} van alle merken</Link></p>
      </div>
    </div>
  );
}
