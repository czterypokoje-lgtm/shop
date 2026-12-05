import { isB2B } from '@/lib/b2b';
import { ProductPage, productMetadata } from '@/app/product/[slug]/ProductPage';

/*
 * Dynamic twin of /product/[slug] for visitors carrying the B2B cookie; the
 * proxy rewrites them here, the browser URL stays /product/[slug]. Reads the
 * cookie, so it renders per request, which is fine: a handful of trade
 * customers, never a crawler.
 */
export const generateMetadata = productMetadata;

export default async function Page(props: { params: Promise<{ slug: string }> }) {
  return ProductPage({ ...props, b2b: await isB2B() });
}
