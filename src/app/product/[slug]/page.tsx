import { ProductPage, productMetadata } from './ProductPage';

/*
 * Cached for 5 minutes, then rebuilt on the next visit (same window as the
 * homepage). Without generateStaticParams Next renders a dynamic segment on
 * every request, which is how Meta's ads crawler turned 948 products into
 * 1.65M function runs on 2026-12-05.
 *
 * Nothing here may read cookies or headers: that throws DYNAMIC_SERVER_USAGE
 * in a cached route. Trade products are therefore 404 here, and a visitor with
 * the B2B cookie is rewritten by src/proxy.ts to /b2b/product/[slug].
 */
export const revalidate = 300;
export function generateStaticParams() {
  return [];
}

export const generateMetadata = productMetadata;

export default function Page(props: { params: Promise<{ slug: string }> }) {
  return ProductPage({ ...props, b2b: false });
}
