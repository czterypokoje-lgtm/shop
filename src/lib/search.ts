import type { ShopProduct } from '@/lib/shopCatalog';
import { sortProducts } from '@/lib/catalog';

/** Lower case, accents off: "citroen" has to find Citroën and "skoda" Škoda. */
function fold(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** `JPR105E`, `jpr-105 e` and `jpr105e` all have to find the same article. */
function normalise(value: string): string {
  return fold(value).replace(/[^a-z0-9]/g, '');
}

export interface Hit {
  product: ShopProduct;
  score: number;
}

/** What people type, and what the catalogue calls it. */
const ALIASES: Record<string, string> = {
  vw: 'volkswagen',
  mb: 'mercedes',
  merc: 'mercedes',
  chevy: 'chevrolet',
  sleutelhuis: 'behuizing',
  sleutelkap: 'behuizing',
  sleutelkast: 'behuizing',
  reservesleutel: 'autosleutel',
  reservesleutels: 'autosleutel',
  contactsleutel: 'autosleutel',
};

/** A build year. The catalogue has no year to match, so "dacia duster 2012" found nothing. */
const YEAR = /^(19[5-9]\d|20[0-4]\d)$/;

/** The query as the catalogue can answer it: accents folded, make abbreviations spelled out. */
function prepare(query: string): string {
  return fold(query).trim().split(/\s+/).filter(Boolean).map((t) => ALIASES[t] ?? t).join(' ');
}

/** The query without build years, or null when that leaves nothing new to search on. */
function withoutYears(query: string): string | null {
  const tokens = query.trim().split(/\s+/).filter(Boolean);
  const kept = tokens.filter((t) => !YEAR.test(t));
  return kept.length && kept.length < tokens.length ? kept.join(' ') : null;
}

function haystackOf(product: ShopProduct): string {
  return fold(
    [
      product.titleNl || product.title || '',
      (product.makes ?? []).join(' '),
      product.category ?? '',
      product.subcategory ?? '',
      product.chip ?? '',
      product.blade ?? '',
      product.frequency ?? '',
      // The models it fits: "combo", "grande punto" and "megane" are what
      // people actually type, and until the fitment list was read off the
      // supplier's pages there was nothing here to match them against.
      product.fitment.map((f) => `${f.make} ${f.model}`).join(' '),
    ].join(' ')
  );
}

/**
 * Ranked search over the catalogue.
 *
 * The single most common query in this trade is an article code copied off an
 * old key or a supplier's quote — so an exact code match has to come first and
 * on its own. Everything else is a fallback for people who do not have a code.
 */
export function searchProducts(products: ShopProduct[], query: string): Hit[] {
  const hits = rank(products, query);
  if (hits.length) return hits;
  // Only once the query as typed found nothing: "2008" is a build year to one customer and a Peugeot to the next.
  const fallback = withoutYears(query);
  return fallback ? rank(products, fallback) : hits;
}

function rank(products: ShopProduct[], query: string): Hit[] {
  const q = prepare(query);
  if (q.length < 2) return [];

  const nq = normalise(q);
  const words = q.split(/\s+/).filter((w) => w.length > 1);

  const hits: Hit[] = [];

  // Keys and housings before loose coils and batteries: with the same score this order decides, not the alphabet.
  for (const product of sortProducts(products)) {
    const code = normalise(product.articleCode ?? '');
    const nTitle = normalise(product.titleNl || product.title || '');

    let score = 0;

    const fitsModel = product.fitment.some(
      (f) => nq.length >= 3 && normalise(`${f.make}${f.model}`).includes(nq)
    );
    if (fitsModel) score += 150;

    if (code && code === nq) score += 1000;
    else if (code && code.startsWith(nq) && nq.length >= 3) score += 500;
    else if (nq.length >= 3 && nTitle.includes(nq)) score += 200;

    /*
     * Every word has to appear somewhere, so "bmw smart key" does not match a
     * product that is merely a BMW something.
     *
     * Dutch plurals are matched loosely on purpose: the catalogue says
     * "printplaten" and "behuizingen" while a customer types "printplaat" and
     * "behuizing". Without this, the most natural search term for a category
     * returns nothing.
     */
    const haystack = haystackOf(product);

    const matchesWord = (word: string): boolean => {
      if (haystack.includes(word)) return true;
      // printplaat -> printplat(en), behuizing -> behuizingen, sleutel -> sleutels
      const stem = word.replace(/(en|s)$/, '').replace(/([aeiou])\1/g, '$1');
      return stem.length >= 4 && haystack.includes(stem);
    };

    if (words.length > 0 && words.every(matchesWord)) {
      // Named in the title beats only being in the fitment list: a Mercedes key before a Renault key that also fits one.
      const title = fold(product.titleNl || product.title || '');
      score += 100 + words.length + words.filter((w) => title.includes(w)).length;
    }

    if (score > 0) hits.push({ product, score });
  }

  return hits
    .sort((a, b) => b.score - a.score)
    .slice(0, 120);
}

/** "fiat panda transpondersleutel" names a car we know: make, model as the catalogue writes it, and the year if typed. */
export function carInQuery(products: ShopProduct[], query: string): { make: string; model: string; year: number } | null {
  const words = (v: string) => ` ${fold(v).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const q = words(prepare(query));
  let best: { make: string; model: string } | null = null;
  for (const { make, model } of products.flatMap((p) => p.fitment)) {
    // The longest name wins: "Golf Plus" before "Golf".
    if (make && model && model.length > (best?.model.length ?? 0) && q.includes(words(make)) && q.includes(words(model))) best = { make, model };
  }
  return best && { ...best, year: Number(q.split(' ').find((w) => YEAR.test(w))) || 0 };
}

/** True when `a` becomes `b` with one letter added, dropped, replaced or swapped with its neighbour. */
function oneTypoApart(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const restA = a.slice(i);
  const restB = b.slice(i);
  if (a.length === b.length) {
    if (restA.slice(1) === restB.slice(1)) return true; // replaced
    return restA.length >= 2 && restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2); // swapped
  }
  return a.length > b.length ? restA.slice(1) === restB : restB.slice(1) === restA; // dropped / added
}

/**
 * Search, and when that finds nothing, once more with each unknown word
 * replaced by a catalogue word one typo away ("zafrra" → "zafira"). `corrected`
 * is the query that was actually answered, so the page can say so.
 *
 * Only words of five letters or more are corrected: on a short word or an
 * article code one letter's difference is a different article.
 */
export function searchWithCorrection(products: ShopProduct[], query: string): { hits: Hit[]; corrected: string | null } {
  const hits = searchProducts(products, query);
  if (hits.length) return { hits, corrected: null };

  const words = prepare(withoutYears(query) ?? query).split(/\s+/).filter(Boolean);

  // Each catalogue word, with the number of products it appears in: the more common one wins a tie.
  const vocabulary = new Map<string, number>();
  for (const product of products) {
    for (const word of new Set(haystackOf(product).split(/[^a-z]+/))) {
      if (word.length >= 4) vocabulary.set(word, (vocabulary.get(word) ?? 0) + 1);
    }
  }

  let changed = false;
  const fixed = words.map((word) => {
    if (word.length < 5 || !/^[a-z]+$/.test(word) || vocabulary.has(word)) return word;
    let best: string | null = null;
    let bestCount = 0;
    for (const [candidate, count] of vocabulary) {
      if (count > bestCount && oneTypoApart(word, candidate)) { best = candidate; bestCount = count; }
    }
    if (!best) return word;
    changed = true;
    return best;
  });
  // Then without the words no article knows, then without the last word: "audi a3 8p" still has to show the A3.
  const all = products.map(haystackOf).join(' ');
  const known = fixed.filter((w) => w.length > 1 && all.includes(w));
  for (const attempt of [changed ? fixed : [], known.length < fixed.length ? known : [], known.slice(0, -1)]) {
    if (!attempt.length) continue;
    const corrected = attempt.join(' ');
    const second = searchProducts(products, corrected);
    if (second.length) return { hits: second, corrected };
  }
  return { hits, corrected: null };
}
