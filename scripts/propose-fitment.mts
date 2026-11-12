/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck — a Node script, run not compiled (same loader trick as try-find-parts.mts).
//
// Which car models does the supplier's own text name, for products that have
// no fit rows at all? No AI. The catalogue audit found about 500 consumer
// products the chat can never show because they list a make and nothing else.
// For some of them the supplier's German text does name the model, a series
// number or a chassis code. This finds those and writes them as PROPOSALS:
//   node scripts/propose-fitment.mts
//   -> reports/fitment-proposals.json / .csv / .md
// Nothing is applied. A proposal never carries years the supplier did not
// write, so it can make a part show up "to be checked", never as "fits".
import { registerHooks } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') return { url: 'data:text/javascript,', shortCircuit: true };
    const withExt = (s: string) => (/\.(ts|tsx|mts|js|mjs|jsx|json)$/.test(s) ? s : `${s}.ts`);
    if (specifier.startsWith('@/')) return nextResolve(new URL(`../src/${withExt(specifier.slice(2))}`, import.meta.url).href, context);
    if (specifier.startsWith('./') && context.parentURL?.includes('/src/')) return nextResolve(withExt(specifier), context);
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    return url.endsWith('.json') ? nextLoad(url, { ...context, importAttributes: { type: 'json' } }) : nextLoad(url, context);
  },
});

const { GENERATIONS } = await import('../src/lib/chat/generations.ts');

const fold = (s: string) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const key = (s: string) => fold(s).replace(/[^a-z0-9]/g, '');
const esc = (s: string) => s.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
const word = (w: string) => new RegExp(`(^|[^a-z0-9])${esc(w)}([^a-z0-9]|$)`);

/** Model names that are also ordinary words or brand names: they only count right after their make ("Nissan Note"). */
const AMBIGUOUS = new Set(['style', 'note', 'up', 'one', 'ka', 'ram', 'cube', 'leaf', 'soul', 'spark', 'life', 'city', 'jazz', 'logo', 'fit', 'holden', 'kymco', 'pro', 'max', 'plus', 'van', 'bus', 'sport', 'active', 'life', 'edge', 'fox', 'beat', 'move']);

/** Every model the catalogue already knows for a make, without a trailing generation ("Golf VI" -> "Golf"). */
export function knownModels(products: { fitment: { make: string; model: string }[] }[]): Map<string, string[]> {
  const by = new Map<string, Set<string>>();
  for (const p of products) {
    for (const f of p.fitment ?? []) {
      if (!f?.make || !f?.model) continue;
      const base = f.model.replace(/\s+(?:[IVX]{1,4}|[A-Z]|Mk ?\d|[A-Z]\d{2,3})$/, '').trim();
      if (base) (by.get(f.make) ?? by.set(f.make, new Set()).get(f.make)!).add(base);
    }
  }
  return new Map([...by].map(([make, set]) => [make, [...set]]));
}

const generationTable = (make: string) => GENERATIONS[key(make).startsWith('mercedes') ? 'mercedes' : key(make)];

/** "3serie" -> "3-serie", "aklasse" -> "A-Klasse", "xtrail" -> the catalogue's own spelling when it has one. */
function displayModel(make: string, modelKey: string, known: string[]): string {
  const hit = known.find((m) => key(m) === modelKey);
  if (hit) return hit;
  if (/^\dserie$/.test(modelKey)) return `${modelKey[0]}-serie`;
  if (/klasse$/.test(modelKey)) return `${modelKey.replace(/klasse$/, '').toUpperCase()}-Klasse`;
  return modelKey.charAt(0).toUpperCase() + modelKey.slice(1);
}

export interface Proposal {
  make: string;
  model: string;
  from: number;
  to: number;
  /** model: the text names the model. code: the text names a chassis code or series number that belongs to this model. */
  how: 'model' | 'model+years' | 'code';
  evidence: string;
}

const snippet = (text: string, at: number) => text.slice(Math.max(0, at - 40), at + 70).replace(/\s+/g, ' ').trim();

/**
 * What the supplier's text says about cars, for one product.
 * `makes` are the product's own makes; a sister make only counts when the text writes it out next to a model.
 */
export function proposeFor(product: { makes: string[]; title?: string; excerpt?: string }, models: Map<string, string[]>): Proposal[] {
  const raw = `${product.title ?? ''} ${product.excerpt ?? ''}`;
  // "Passende Fräser: F11 - F22" names cutters, not chassis codes.
  const text = fold(raw).replace(/(?:fraser|taster)\s+[a-z]\d{2}\s*-\s*[a-z]\d{2}/g, ' ');
  const out = new Map<string, Proposal>();
  const add = (p: Proposal) => { const k = `${key(p.make)}|${key(p.model)}`; if (!out.has(k)) out.set(k, p); };

  const makesInPlay = new Set(product.makes ?? []);
  for (const make of models.keys()) if (make.length >= 3 && word(fold(make)).test(text)) makesInPlay.add(make);

  for (const make of makesInPlay) {
    const mk = fold(make);
    // 1. A model name, written out.
    for (const model of models.get(make) ?? []) {
      const m = fold(model);
      // A "model" that is really another make (Pontiac, Holden) or a lock maker (Neimann) is noise in the catalogue's own rows.
      if (models.has(model) || [...models.keys()].some((k) => fold(k) === m) || /neimann|\bpsa\b/.test(m)) continue;
      const short = m.replace(/[^a-z0-9]/g, '').length < 4 || /^\d+$/.test(m) || AMBIGUOUS.has(m);
      const re = short ? new RegExp(`(^|[^a-z0-9])${esc(mk)}[\\s-]+${esc(m)}([^a-z0-9]|$)`) : word(m);
      const hit = re.exec(text);
      if (hit) add({ make, model, from: 0, to: 9999, how: 'model', evidence: snippet(raw, hit.index) });
    }
    // 2. A chassis code, or a Mercedes series number after "Baureihe".
    const table = generationTable(make);
    if (!table) continue;
    const series = key(make).startsWith('mercedes') ? /baureihe:?\s*([\d\s,/-]{3,40})/.exec(text) : null;
    const numbers = series ? [...series[1].matchAll(/\d{3}/g)].map((x) => x[0]) : [];
    for (const [modelKey, codes] of Object.entries(table)) {
      for (const code of Object.keys(codes)) {
        const distinct = /^[a-z]\d{2,3}$/.test(code);
        const hit = distinct ? word(code).exec(text) : null;
        const bySeries = distinct && numbers.includes(code.slice(1));
        if (!hit && !bySeries) continue;
        const name = displayModel(make, modelKey, models.get(make) ?? []);
        // The code goes into the model name, so the generation table (not invented years) decides which cars see it.
        add({ make, model: `${name} ${code.toUpperCase()}`, from: 0, to: 9999, how: 'code', evidence: snippet(raw, hit ? hit.index : series!.index) });
      }
    }
  }

  // 3. Years, only when the text is unambiguous: one model, one range written as years.
  const list = [...out.values()];
  const ranges = [...raw.matchAll(/(?:Bj\.?|Baujahr|Modelljahr)?\s*((?:19[89]|20[0-2])\d)\s*(?:-|–|bis)\s*((?:19[89]|20[0-2])\d)/g)];
  if (list.length === 1 && list[0].how === 'model' && ranges.length === 1) {
    const [a, b] = [Number(ranges[0][1]), Number(ranges[0][2])];
    if (a <= b) Object.assign(list[0], { from: a, to: b, how: 'model+years' });
  }
  return list;
}

/* ── run ──────────────────────────────────────────────────────────────── */

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { getShopProducts } = await import('../src/lib/shopCatalog.ts');
  const { isConsumerProduct } = await import('../src/lib/focus.ts');
  const products = await getShopProducts();
  const models = knownModels(products);
  const targets = products.filter((p) => p.audience === 'public' && isConsumerProduct(p) && p.category !== 'batterijen' && (p.fitment ?? []).length === 0);

  const rows = targets
    .map((p) => ({ code: p.id, slug: p.slug, path: `/product/${p.urlSlug}`, title: p.titleNl, category: p.category, makes: p.makes ?? [], proposals: proposeFor(p, models) }))
    .filter((r) => r.proposals.length);
  const count = (how: string) => rows.filter((r) => r.proposals.some((x) => x.how === how)).length;
  const noMake = targets.filter((p) => !(p.makes ?? []).length).length;

  mkdirSync(new URL('../reports/', import.meta.url), { recursive: true });
  const out = (name: string) => fileURLToPath(new URL(`../reports/${name}`, import.meta.url));
  const report = { generated_at: new Date().toISOString(), without_fit_rows: targets.length, without_make: noMake, with_proposal: rows.length, rows };
  writeFileSync(out('fitment-proposals.json'), `${JSON.stringify(report, null, 2)}\n`);
  const csv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  writeFileSync(
    out('fitment-proposals.csv'),
    ['article,title,category,make,model,from,to,how,evidence,path', ...rows.flatMap((r) => r.proposals.map((x) => [r.code, r.title, r.category, x.make, x.model, x.from || '', x.to === 9999 ? '' : x.to, x.how, x.evidence, r.path].map(csv).join(',')))].join('\n') + '\n',
  );
  const md = [
    '# Model önerileri (tedarikçi metninden)',
    '',
    `Tarih: ${report.generated_at.slice(0, 10)}`,
    '',
    '## Kısa özet',
    '',
    `- Model bilgisi hiç olmayan araç sahibi ürünü: **${targets.length}**. Bunların ${noMake} tanesinde marka da yok.`,
    `- Tedarikçinin kendi metninde bir model, seri numarası ya da kasa kodu geçen ürün: **${rows.length}**.`,
    `- Geri kalan **${targets.length - rows.length}** üründe tedarikçi metni sadece markayı söylüyor; model bilgisi katalogda yok, buradan çıkarılamaz.`,
    '',
    '## Öneri türleri',
    '',
    `- Model adı açık yazılmış: ${count('model')} ürün`,
    `- Model adı ve yıl aralığı açık yazılmış: ${count('model+years')} ürün`,
    `- Kasa kodu ya da Mercedes seri numarası yazılmış: ${count('code')} ürün`,
    '',
    'Hiçbir öneri uygulanmadı. Yıl, sadece tedarikçi yazdıysa eklenir; bu yüzden bir öneri ürünü sohbette "kontrol gerekli" diye gösterebilir, "uyar" diye değil.',
    '',
    '## Öneriler',
    '',
    '| Ürün kodu | Başlık | Önerilen modeller | Kanıt (tedarikçi metni, Almanca) |',
    '|---|---|---|---|',
    ...rows.map((r) => `| ${r.code} | ${r.title.slice(0, 70).replace(/\|/g, '/')} | ${r.proposals.map((x) => `${x.make} ${x.model}${x.how === 'model+years' ? ` (${x.from}–${x.to})` : ''}`).join(', ').slice(0, 160)} | ${r.proposals[0].evidence.slice(0, 110).replace(/\|/g, '/')} |`),
    '',
  ].join('\n');
  writeFileSync(out('fitment-proposals.md'), md);

  console.log(`Model bilgisi olmayan ürün: ${targets.length} (${noMake} tanesinde marka da yok)`);
  console.log(`Tedarikçi metninden öneri çıkan ürün: ${rows.length} (model: ${count('model')}, model+yıl: ${count('model+years')}, kasa kodu: ${count('code')})`);
  console.log(`Öneri çıkmayan: ${targets.length - rows.length}`);
  console.log('Dosyalar: reports/fitment-proposals.md, .csv, .json');
}
