/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck — a Node script, run not compiled (same loader trick as check-chat-agent.mts).
// What the chat's parts search shows for a car, against the real catalogue:
//   node scripts/try-find-parts.mts "Fiat" "Panda" 2006
//   node scripts/try-find-parts.mts            (a fixed list of common cars)
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    // "server-only" throws outside Next's server build; here it is just a marker.
    if (specifier === 'server-only') return { url: 'data:text/javascript,', shortCircuit: true };
    const withExt = (s: string) => (/\.(ts|tsx|mts|js|mjs|jsx|json)$/.test(s) ? s : `${s}.ts`);
    if (specifier.startsWith('@/')) return nextResolve(new URL(`../src/${withExt(specifier.slice(2))}`, import.meta.url).href, context);
    if (specifier.startsWith('./') && context.parentURL?.includes('/src/')) return nextResolve(withExt(specifier), context);
    return nextResolve(specifier, context);
  },
  // The app imports its JSON data without an import attribute (the bundler allows it, bare Node does not).
  load(url, context, nextLoad) {
    return url.endsWith('.json') ? nextLoad(url, { ...context, importAttributes: { type: 'json' } }) : nextLoad(url, context);
  },
});

const { findParts } = await import('../src/lib/chat/tools.ts');
const { getShopProducts } = await import('../src/lib/shopCatalog.ts');

const products = await getShopProducts();
const deps = { products: async () => products, lookupPlate: async () => ({ ok: false, reason: 'unavailable' }) };
const [make, model, year] = process.argv.slice(2);
const cars = make
  ? [[make, model, Number(year) || 0]]
  : [['Fiat', 'Panda', 2006], ['Volkswagen', 'Golf', 2016], ['Opel', 'Corsa', 2015], ['Peugeot', '207', 2010], ['Ford', 'Focus', 2019], ['Kia', 'Picanto', 2018], ['BMW', '3-serie', 2012], ['Renault', 'Clio', 2014], ['Toyota', 'Yaris', 2017], ['Mercedes-Benz', 'A 180', 2015]];

console.log(`${products.length} products in the catalogue`);
for (const [mk, md, yr] of cars) {
  const r = await findParts({ make: mk, model: md, year: yr || undefined }, deps);
  console.log(`\n${mk} ${md} ${yr || ''}: ${r.status}, ${r.count} shown`);
  for (const p of r.products) console.log(`  [${p.fit === 'fits' ? 'FITS ' : 'check'}] ${p.price.padEnd(8)} ${p.title.slice(0, 95)}`);
}
