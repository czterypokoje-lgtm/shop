import { getShopProducts } from '@/lib/shopCatalog';
import { makePages, type MakeCategory } from '@/lib/makeCategory';
import MakeTileList from './MakeTileList';

/** "Kies uw merk" above a range: one tile per make, with that make's own key on it. */
export default async function MakeTiles({ category }: { category: MakeCategory }) {
  const makes = makePages(await getShopProducts(), category);
  return <MakeTileList makes={makes.map((m) => ({ make: m.make, slug: m.makeSlug, photo: m.photo, count: m.products.length, href: `/merk/${m.makeSlug}/${category}` }))} />;
}
