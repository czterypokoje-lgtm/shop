/* eslint-disable @typescript-eslint/ban-ts-comment, @typescript-eslint/no-explicit-any */
// @ts-nocheck — a Node script, run not compiled (same loader trick as try-find-parts.mts).
// Catalogue audit: checks every product the shop shows against a list of rules and writes
//   reports/catalog-audit.json, reports/catalog-audit.csv, reports/catalog-audit.md
//   node scripts/audit-catalog.mts          (public products, what the shop shows)
//   node scripts/audit-catalog.mts --all    (also the trade-only lines)
// No AI, no network, no cost. The rules are exported so scripts/check-audit-catalog.mts can test them.
import { registerHooks } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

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

/* ── choices (each one is explained in reports/catalog-audit-agent.md and the final report) ───────── */

export const T = {
  shortDescription: 80, // chars of plain text; the 10th percentile of consumer products is ~70
  shortMeta: 20, // below this a meta description says nothing (the median is ~40, so a higher bar fires on most products)
  titleMin: 15,
  priceCheck: 400, // a human look, not an error
  minMargin: 0.1, // on the price without VAT
  vat: 0.21, // same as VAT_RATE in src/lib/money.ts; copied so the rules stay testable without the app
  sharedPhotoMin: 2, // the same file on 2+ products of different makes
  systemicShare: 0.6, // a rule that fires on more than this share of consumer products describes the data model
  keylessFromYear: 2003, // smart keys listed for cars older than this
  keylessToYear: 2005, // ... or ending before this
  minYear: 1980,
};

export const SEV = { blocker: 4, high: 3, medium: 2, low: 1 };

/** One line per rule: severity and the Turkish explanation the owner reads. */
export const RULES = {
  'photo-none': ['high', 'Ürünün hiç fotoğrafı yok.'],
  'photo-single': ['low', 'Ürünün sadece bir fotoğrafı var (galeri yok).'],
  'photo-not-clean': ['medium', 'Fotoğraf var ama tedarikçi logosu / filigran şüphesi var (temiz değil).'],
  'photo-shared': ['low', 'Aynı fotoğraf dosyası, birbiriyle ilgisiz markaların ürünlerinde kullanılmış (aynı kasa olabilir ama bir insan bakmalı).'],
  'desc-none': ['high', 'Açıklama yok.'],
  'desc-short': ['medium', 'Açıklama çok kısa.'],
  'lang-de': ['high', 'Müşterinin gördüğü metin (başlık, açıklama ya da meta açıklama) Almanca kalmış.'],
  'lang-en': ['high', 'Müşterinin gördüğü metin İngilizce kalmış.'],
  'title-weak': ['medium', 'Başlık sadece bir tedarikçi kodu ya da 15 karakterden kısa.'],
  'title-duplicate': ['medium', 'Aynı başlık başka bir üründe de var; müşteri ikisini ayıramaz.'],
  'meta-missing': ['medium', 'Meta açıklaması (Google sonuç metni) yok.'],
  'meta-short': ['low', 'Meta açıklaması çok kısa (20 karakterden az).'],
  'fit-none': ['high', 'Hiç araç uyumu (model) satırı yok; sohbet bu ürünü hiçbir araca gösteremez.'],
  'fit-no-model': ['high', 'Uyum satırında marka var ama model yok.'],
  'fit-never-confirmable': ['high', 'Hiçbir satırda iki yıl birden yazılı değil; uyum asla "uyar" diye onaylanamaz.'],
  'fit-years-reversed': ['high', 'Başlangıç yılı bitiş yılından sonra.'],
  'fit-years-range': ['low', 'Yıl 1980 ile gelecek yıl arasında değil (eski araç olabilir, bir insan bakmalı).'],
  'make-fit-mismatch': ['low', 'Marka listesi ile uyum satırlarındaki markalar birbirini tutmuyor.'],
  'buttons-contradiction': ['high', 'Başlıktaki tuş sayısı ile "tuş sayısı" alanı birbirini tutmuyor.'],
  'frequency-contradiction': ['high', 'Başlıktaki frekans ile "frekans" alanı birbirini tutmuyor.'],
  'smartkey-category': ['medium', 'Başlık "smart key / keyless" diyor ama kategori smart-keys değil (ya da tersi).'],
  'title-make-missing': ['medium', 'Başlıkta bir marka geçiyor ama ürünün marka listesinde yok.'],
  'smartkey-too-old': ['medium', 'Smart key ama uyum listesi 2005 öncesinde bitiyor ya da 2003 öncesi araç içeriyor.'],
  'shell-has-electronics': ['medium', 'Kasa (behuizing) ama çip ya da frekans değeri var; kasada elektronik olmaz.'],
  'workshop-shown-public': ['medium', 'Atölye ürünü ama herkese açık ve başlığında araç markası geçiyor; müşteriye yanlışlıkla gösterilebilir.'],
  'price-missing': ['high', 'Fiyat yok ya da 0.'],
  'price-below-cost': ['blocker', 'Satış fiyatı alış fiyatının altında.'],
  'margin-low': ['high', 'KDV hariç kâr payı %10 altında.'],
  'price-high': ['low', 'Müşteri ürünü 400 euro üstünde; bir insan bakmalı (hata olmayabilir).'],
  'stock-no-price': ['blocker', 'Stokta görünüyor ama fiyatı yok; satın alınamaz.'],
};

/* ── small helpers; the data may be dirty, so nothing here trusts a type ───────────────────────── */

const str = (x: unknown) => (typeof x === 'string' ? x : '');
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const arr = (x: unknown) => (Array.isArray(x) ? x : []);
const plain = (html: unknown) => str(html).replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const lower = (s: string) => s.toLowerCase();

const DE = new Set(['für', 'mit', 'und', 'der', 'die', 'das', 'zum', 'zur', 'nicht', 'auch', 'kompatibel', 'passend', 'funkschlüssel']);
const EN = new Set(['the', 'with', 'for', 'and', 'remote', 'shell', 'compatible', 'fits', 'replacement', 'case']);
const NL = new Set(['voor', 'met', 'en', 'de', 'het', 'sleutel', 'behuizing', 'geschikt', 'een', 'van', 'op', 'uw', 'is', 'wordt']);
const DE_STEM = /schl[üu]ssel|geh[äa]use/;

/** 'de', 'en' or null: which foreign language this customer-facing text is written in. */
export function foreignLanguage(text: unknown): 'de' | 'en' | null {
  const words = lower(str(text)).split(/[^a-zäöüßé]+/).filter(Boolean);
  if (words.length < 3) return null;
  const hits = (set: Set<string>) => new Set(words.filter((w) => set.has(w))).size;
  const de = hits(DE) + (DE_STEM.test(lower(str(text))) ? 1 : 0);
  const en = hits(EN);
  const nl = hits(NL);
  // "smart key" and "remote" are fine inside a Dutch sentence, so one stray word never decides.
  if (de >= 2 && de > nl) return 'de';
  if (de >= 1 && nl === 0) return 'de';
  if (en >= 2 && en > nl) return 'en';
  return null;
}

const MAKE_STOP = new Set(['smart', 'mini', 'ds', 'mg', 'seat', 'alle', 'overige', 'universeel']); // also ordinary words
const re = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Makes named in a title, matched on whole words so "Opel" is not found inside "Vauxhall Opelite". */
export function makesInTitle(title: string, vocabulary: string[]): string[] {
  const t = lower(title).replace(/[-–]/g, ' ');
  const found = vocabulary.filter((m) => {
    const key = lower(m).replace(/[-–]/g, ' ');
    return key.length >= 3 && !MAKE_STOP.has(key) && new RegExp(`(^|[^a-z0-9])${re(key)}([^a-z0-9]|$)`).test(t);
  });
  // "Land Rover" must not also count as the separate make "Rover", nor "Mercedes-Benz" as "Mercedes".
  const words = (m: string) => lower(m).replace(/[-–]/g, ' ');
  return found.filter((m) => !found.some((o) => o !== m && words(o).length > words(m).length && new RegExp(`(^| )${re(words(m))}( |$)`).test(words(o))));
}

const FREQ_IN_TITLE = /\b(315|433|434|868|902|915)(?:[.,]\d+)?\s*mhz/gi;
const SMART_WORDS = /keyless|smart\s?key|kessy|proximity/i;
const NOT_A_KEY = /behuizing|printplaat|batterij|accu|cover|case|shell/i;

const hasBothYears = (f: any) => num(f?.from) > 0 && num(f?.to) > 0 && num(f?.to) < 9999;
const yearsUnknown = (f: any) => !(num(f?.from) > 0) && !(num(f?.to) > 0 && num(f?.to) < 9999);

/* ── the rules for one product ─────────────────────────────────────────────────────────────────── */

/**
 * ctx: { isConsumer, makeVocabulary, imageUsers: Map<file, products[]>, titleCount: Map<title, n>, year }
 * Returns [{ rule, detail }]. Severity comes from RULES, so it can never drift from the report.
 */
export function auditProduct(p: any, ctx: any): { rule: string; detail: string }[] {
  const out: { rule: string; detail: string }[] = [];
  const add = (rule: string, detail: string) => out.push({ rule, detail });
  if (!p || typeof p !== 'object') return out;

  const category = str(p.category);
  const titleNl = str(p.titleNl);
  const makes = arr(p.makes).filter((m) => typeof m === 'string' && m);
  const fitment = arr(p.fitment).filter((f) => f && typeof f === 'object');
  const images = arr(p.images).filter((u) => typeof u === 'string' && u);
  const image = str(p.image);
  const price = num(p.price);
  const cost = num(p.costPrice);
  const buttons = num(p.buttons);
  const frequency = str(p.frequency);
  const consumer = Boolean(ctx.isConsumer);
  const year = ctx.year ?? new Date().getFullYear();
  const carCategory = ['afstandsbedieningen', 'smart-keys', 'behuizingen', 'printplaten', 'transpondersleutels'].includes(category);

  /* Photos */
  if (!image && !images.length) add('photo-none', 'image empty');
  else {
    if (images.length <= 1) add('photo-single', `${images.length} photo`);
    if (p.cleanPhoto === false) add('photo-not-clean', 'cleanPhoto=false');
    const users = ctx.imageUsers?.get(image) ?? [];
    // Variants share a photo and a make (Renault, or Renault + Dacia); a photo shared by unrelated makes is suspect.
    const mine = new Set(makes.map(norm));
    const unrelated = users.filter((u: any) => u !== p && mine.size && !arr(u.makes).some((m: any) => mine.has(norm(str(m)))));
    if (users.length >= T.sharedPhotoMin && unrelated.length) add('photo-shared', `${image} also on ${unrelated.length} product(s) of another make: ${str(unrelated[0].slug)}`);
  }

  /* Text */
  const description = plain(p.descriptionNl);
  if (!description) add('desc-none', 'descriptionNl empty');
  else if (description.length < T.shortDescription) add('desc-short', `${description.length} chars`);
  for (const [field, text] of [['titleNl', titleNl], ['descriptionNl', description], ['metaDescriptionNl', str(p.metaDescriptionNl)]]) {
    const lang = foreignLanguage(text);
    if (lang) add(lang === 'de' ? 'lang-de' : 'lang-en', field);
  }
  // Lines the supplier text could not translate are shown as written, so they count as customer-facing text.
  for (const note of arr(p.supplierNote)) {
    const lang = foreignLanguage(note);
    if (lang) add(lang === 'de' ? 'lang-de' : 'lang-en', `supplierNote: ${str(note).slice(0, 60)}`);
  }
  if (titleNl.length < T.titleMin || !/[a-zà-ÿ]{4,}/.test(titleNl)) add('title-weak', `"${titleNl}" (${titleNl.length} chars)`);
  if (titleNl && (ctx.titleCount?.get(titleNl) ?? 0) > 1) add('title-duplicate', `${ctx.titleCount.get(titleNl)} products share this title`);
  const meta = str(p.metaDescriptionNl).trim();
  if (!meta) add('meta-missing', 'metaDescriptionNl empty');
  else if (meta.length < T.shortMeta) add('meta-short', `${meta.length} chars`);

  /* Fit data */
  if (consumer) {
    if (!fitment.length && category !== 'batterijen') add('fit-none', makes.length ? `makes only: ${makes.join(', ')}` : 'no make, no model');
  }
  if (fitment.length) {
    const noModel = fitment.filter((f) => !str(f.model).trim());
    if (noModel.length) add('fit-no-model', `${noModel.length} of ${fitment.length} rows without model`);
    if (!fitment.some(hasBothYears)) add('fit-never-confirmable', `${fitment.length} rows, ${fitment.filter(yearsUnknown).length} without any year`);
    const reversed = fitment.filter((f) => num(f.from) > 0 && num(f.to) > 0 && num(f.to) < 9999 && num(f.from) > num(f.to));
    if (reversed.length) add('fit-years-reversed', reversed.map((f) => `${f.model} ${f.from}>${f.to}`).slice(0, 3).join('; '));
    const out_ = fitment.filter((f) => (num(f.from) > 0 && (num(f.from) < T.minYear || num(f.from) > year + 1)) || (num(f.to) > 0 && num(f.to) < 9999 && (num(f.to) < T.minYear || num(f.to) > year + 1)));
    if (out_.length) add('fit-years-range', out_.map((f) => `${f.model} ${f.from}-${f.to}`).slice(0, 3).join('; '));
    const fitMakes = new Set(fitment.map((f) => norm(str(f.make))).filter(Boolean));
    const listed = new Set(makes.map(norm));
    const onlyInMakes = makes.filter((m) => !fitMakes.has(norm(m)));
    const onlyInFit = [...fitMakes].filter((m) => !listed.has(m));
    if (onlyInMakes.length || onlyInFit.length) add('make-fit-mismatch', `makes only: ${onlyInMakes.join(',') || '-'}; fitment only: ${onlyInFit.join(',') || '-'}`);
  }

  /* Contradictions */
  const titleButtons = titleNl.match(/(\d)\s*[- ]?(?:knoppen|knops|tasten|buttons)\b/i);
  if (titleButtons && carCategory && Number(titleButtons[1]) !== buttons) add('buttons-contradiction', `title ${titleButtons[1]}, field ${buttons ?? 'empty'}`);
  // The supplier's own title and text are not shown, but they are where the fields came from: if they disagree with a field, one is wrong.
  const supplierText = [str(p.title), str(p.excerpt)];
  const said = [...new Set(supplierText.flatMap((t) => [...t.matchAll(/(?<![+\d])(?<!\+\s)(\d)(?!\d)(?!\s*\+)\s*[- ]?(?:tasten|knoppen|buttons?|tasters?)\b/gi)].map((m) => Number(m[1]))))];
  // "3+1" in the specs is three buttons and a panic button: the supplier then counts four.
  const specButtons = arr(p.specs).filter((r: any) => Array.isArray(r) && /knoppen/i.test(str(r[0]))).map((r: any) => (str(r[1]).match(/\d/g) ?? []).reduce((a: number, d: string) => a + Number(d), 0));
  if (carCategory && said.length === 1 && buttons !== null && said[0] !== buttons && !specButtons.includes(said[0])) add('buttons-contradiction', `supplier text says ${said[0]}, field ${buttons}`);
  const saidFreq = [...new Set(supplierText.flatMap((t) => [...t.matchAll(/\b(315|433|434|868)(?:[.,]\d+)?\s*mhz/gi)].map((m) => m[1])))];
  const fieldFreq = frequency.match(/\d{3}/g) ?? [];
  if (carCategory && saidFreq.length === 1 && fieldFreq.length && !fieldFreq.includes(saidFreq[0])) add('frequency-contradiction', `supplier text says ${saidFreq[0]} MHz, field ${frequency}`);
  const titleFreqs = [...titleNl.matchAll(FREQ_IN_TITLE)].map((m) => m[1]);
  if (titleFreqs.length && carCategory) {
    const fieldFreqs = frequency.match(/\d{3}/g) ?? [];
    if (!titleFreqs.some((f) => fieldFreqs.includes(f))) add('frequency-contradiction', `title ${titleFreqs.join('/')} MHz, field ${frequency || 'empty'}`);
  }
  const saysSmart = SMART_WORDS.test(titleNl) && !NOT_A_KEY.test(titleNl);
  if (saysSmart && category !== 'smart-keys' && carCategory) add('smartkey-category', `title says smart/keyless, category ${category}`);
  if (!saysSmart && category === 'smart-keys' && titleNl) add('smartkey-category', 'category smart-keys, title never says smart/keyless');
  if (makes.length || titleNl) {
    const missing = makesInTitle(titleNl, ctx.makeVocabulary ?? []).filter((m) => !makes.some((x) => norm(x) === norm(m)));
    if (missing.length && category && consumer) add('title-make-missing', `title names ${missing.join(', ')}; makes: ${makes.join(', ') || 'empty'}`);
  }
  if (category === 'smart-keys' || saysSmart) {
    const to = fitment.filter(hasBothYears);
    const tooOld = fitment.filter((f) => num(f.from) > 0 && num(f.from) < T.keylessFromYear);
    const endsEarly = fitment.length > 0 && fitment.every((f) => num(f.to) > 0 && num(f.to) < T.keylessToYear);
    if (category === 'smart-keys' && (tooOld.length || endsEarly)) add('smartkey-too-old', tooOld.length ? `${tooOld.length} rows from before ${T.keylessFromYear}: ${tooOld[0].model} ${tooOld[0].from}` : `all rows end before ${T.keylessToYear}`);
    void to;
  }
  if (category === 'behuizingen' && (str(p.chip) || frequency)) add('shell-has-electronics', `chip "${str(p.chip)}", frequency "${frequency}"`);
  if (!consumer && p.audience === 'public' && makesInTitle(titleNl, ctx.makeVocabulary ?? []).length) add('workshop-shown-public', `${category}: ${titleNl}`);

  /* Price and stock */
  if (price === null || price <= 0) add('price-missing', `price ${p.price}`);
  if (p.inStock === true && (price === null || price <= 0)) add('stock-no-price', 'inStock true, price missing');
  if (price !== null && price > 0 && cost !== null && cost > 0) {
    if (price < cost) add('price-below-cost', `price ${price} < cost ${cost}`);
    else if ((price / (1 + T.vat) - cost) / (price / (1 + T.vat)) < T.minMargin) add('margin-low', `price ${price}, cost ${cost}`);
  }
  if (consumer && price !== null && price > T.priceCheck) add('price-high', `price ${price}`);
  return out;
}

/** Context shared by all products: who uses a photo, which titles repeat, which makes exist. */
export function buildContext(products: any[], isConsumer: (p: any) => boolean) {
  const list = products.filter((p) => p && typeof p === 'object');
  const imageUsers = new Map<string, any[]>();
  const titleCount = new Map<string, number>();
  const makes = new Set<string>();
  for (const p of list) {
    if (str(p.image)) imageUsers.set(p.image, [...(imageUsers.get(p.image) ?? []), p]);
    if (str(p.titleNl)) titleCount.set(p.titleNl, (titleCount.get(p.titleNl) ?? 0) + 1);
    for (const m of arr(p.makes)) if (typeof m === 'string' && m) makes.add(m);
  }
  return { imageUsers, titleCount, makeVocabulary: [...makes], year: new Date().getFullYear() + 0, isConsumerFn: isConsumer };
}

/** Audits everything. Systemic rules (more than 60% of consumer products) are kept apart. */
export function auditCatalog(products: any[], isConsumer: (p: any) => boolean) {
  const base = buildContext(products, isConsumer);
  const rows = products.filter((p) => p && typeof p === 'object').map((p) => {
    const consumer = Boolean(isConsumer(p));
    const findings = auditProduct(p, { ...base, isConsumer: consumer }).map((f) => ({ ...f, severity: RULES[f.rule][0] }));
    return { p, consumer, findings };
  });
  const consumerCount = rows.filter((r) => r.consumer).length;
  const perRule: Record<string, { consumer: number; workshop: number }> = {};
  for (const r of rows) for (const f of r.findings) (perRule[f.rule] ??= { consumer: 0, workshop: 0 })[r.consumer ? 'consumer' : 'workshop']++;
  const systemic = new Set(Object.entries(perRule).filter(([, c]) => consumerCount && c.consumer / consumerCount > T.systemicShare).map(([k]) => k));
  return { rows, perRule, systemic, consumerCount };
}

/* ── reports ───────────────────────────────────────────────────────────────────────────────────── */

const info = (r: any) => ({
  articleCode: str(r.p.articleCode) || str(r.p.supplierCode) || null,
  slug: str(r.p.slug),
  urlPath: `/product/${str(r.p.urlSlug) || str(r.p.slug)}`,
  titleNl: str(r.p.titleNl),
  category: str(r.p.category) || null,
  price: num(r.p.price),
  consumer: r.consumer,
  inStock: r.p.inStock === true,
});

const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const eur = (n: number | null) => (n === null ? '-' : `€${n.toFixed(2).replace('.', ',')}`);

export function summarize(audit: any, generatedAt: string) {
  const { rows, perRule, systemic, consumerCount } = audit;
  const real = (r: any) => r.findings.filter((f: any) => !systemic.has(f.rule));
  const consumers = rows.filter((r: any) => r.consumer);
  const ready = consumers.filter((r: any) => !real(r).length);
  const byCategory = new Map<string, any[]>();
  for (const r of consumers) byCategory.set(str(r.p.category) || '(boş)', [...(byCategory.get(str(r.p.category) || '(boş)') ?? []), r]);
  const categories = [...byCategory].map(([category, list]) => {
    const counts: Record<string, number> = {};
    for (const r of list) for (const f of real(r)) counts[f.rule] = (counts[f.rule] ?? 0) + 1;
    return {
      category,
      products: list.length,
      ready: list.filter((r) => !real(r).length).length,
      readyShare: Math.round((list.filter((r) => !real(r).length).length / list.length) * 100),
      topProblems: Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([rule, n]) => ({ rule, count: n })),
    };
  }).sort((a, b) => b.products - a.products);
  const weight = (r: any) => real(r).reduce((s: number, f: any) => s + SEV[f.severity], 0);
  const fixFirst = consumers
    .filter((r: any) => r.p.inStock === true && real(r).length >= 1 && real(r).length <= 2 && !real(r).some((f: any) => f.severity === 'blocker'))
    .sort((a: any, b: any) => real(a).length - real(b).length || weight(a) - weight(b) || (num(b.p.price) ?? 0) - (num(a.p.price) ?? 0))
    .map((r: any) => ({ ...info(r), findings: real(r).map((f: any) => ({ rule: f.rule, severity: f.severity, detail: f.detail })) }));
  const hideOrFix = consumers
    .filter((r: any) => real(r).some((f: any) => f.severity === 'blocker'))
    .map((r: any) => ({ ...info(r), findings: real(r).filter((f: any) => f.severity === 'blocker').map((f: any) => ({ rule: f.rule, detail: f.detail })) }));
  const rules = Object.entries(RULES).map(([rule, [severity]]) => ({
    rule, severity,
    consumer: perRule[rule]?.consumer ?? 0,
    workshop: perRule[rule]?.workshop ?? 0,
    systemic: systemic.has(rule),
    example: (() => {
      const hit = rows.find((r: any) => r.consumer && r.findings.some((f: any) => f.rule === rule));
      return hit ? { ...info(hit), detail: hit.findings.find((f: any) => f.rule === rule).detail } : null;
    })(),
  }));
  return {
    generated_at: generatedAt,
    product_count: rows.length,
    consumer_count: consumerCount,
    workshop_count: rows.length - consumerCount,
    ready_count: ready.length,
    thresholds: T,
    systemic_rules: [...systemic],
    rules,
    categories,
    fix_first: fixFirst,
    hide_or_fix: hideOrFix,
  };
}

function markdown(s: any) {
  const L: string[] = [];
  const active = s.rules.filter((r: any) => r.consumer + r.workshop > 0);
  const top = active.filter((r: any) => !r.systemic).sort((a: any, b: any) => b.consumer - a.consumer).slice(0, 5);
  L.push('# Katalog denetimi (Autosleutel24)', '', `Tarih: ${s.generated_at.slice(0, 10)}`, '');
  L.push('## Kısa özet', '');
  L.push(`- Mağazada ${s.product_count} ürün var. Bunların ${s.consumer_count} tanesi araç sahibi içindir, ${s.workshop_count} tanesi atölye stokudur.`);
  L.push(`- Araç sahibi ürünlerinden **${s.ready_count}** tanesi hazır (hiç hata bulunmadı). Bu yüzde ${Math.round((s.ready_count / Math.max(1, s.consumer_count)) * 100)}.`);
  L.push(`- Hazır olmayan ${s.consumer_count - s.ready_count} ürünün her biri aşağıdaki listelerde, ürün ürün görülebilir.`, '');
  L.push('### En büyük 5 sorun', '');
  top.forEach((r: any, i: number) => {
    const ex = r.example;
    L.push(`${i + 1}. **${r.consumer} ürün**: ${RULES[r.rule][1]}${ex ? ` Örnek: ${ex.titleNl}.` : ''}`);
  });
  const sys = s.rules.filter((r: any) => r.systemic);
  if (sys.length) {
    L.push('', '### Her ürünü ilgilendiren konular (tek tek listelenmedi)', '');
    L.push('Bu kurallar ürünlerin %60 ından fazlasında çıkıyor. Bu bir ürün hatası değil, verinin yapısıdır. Tek seferde, toplu düzeltilmelidir.', '');
    for (const r of sys) L.push(`- **${r.rule}**: ${r.consumer} ürün. ${RULES[r.rule][1]}`);
  }
  L.push('', '## Kural tablosu', '', 'Önem derecesi: blocker = böyle satılmamalı, high = satış kaybettirir ya da yanlış sipariş getirir, medium, low. Sayı 0 ise kural çalışıyor ama bu hatayı yapan ürün yok. Not: mağaza stokta olmayan ve fiyatsız ürünleri zaten göstermiyor; bu yüzden fiyat ve stok kuralları bu listede 0 çıkar. Ürün başına teknik ayrıntı JSON ve CSV dosyasındadır.', '');
  L.push('| Kural | Önem | Araç sahibi | Atölye | Ne demek |', '|---|---|---:|---:|---|');
  for (const r of s.rules) L.push(`| ${r.rule}${r.systemic ? ' (tüm katalog)' : ''} | ${r.severity} | ${r.consumer} | ${r.workshop} | ${RULES[r.rule][1]} |`);
  L.push('', '## Kategori özeti', '', '| Kategori | Ürün | Hazır | Hazır % | En sık 3 sorun |', '|---|---:|---:|---:|---|');
  for (const c of s.categories) L.push(`| ${c.category} | ${c.products} | ${c.ready} | ${c.readyShare}% | ${c.topProblems.map((t: any) => `${t.rule} (${t.count})`).join(', ') || '-'} |`);
  L.push('', '## Önce bunları düzeltin', '', `Stokta olan, sadece 1 ya da 2 hatası kalan araç sahibi ürünleri. Hazıra en yakın olanlar başta. Toplam ${s.fix_first.length} ürün, ilk 30 gösteriliyor. Tamamı JSON ve CSV dosyasında.`, '');
  L.push('| # | Ürün kodu | Başlık | Fiyat | Yapılacak |', '|---:|---|---|---:|---|');
  s.fix_first.slice(0, 30).forEach((f: any, i: number) => L.push(`| ${i + 1} | ${f.articleCode ?? f.slug} | ${f.titleNl.replace(/\|/g, '/')} | ${eur(f.price)} | ${f.findings.map((x: any) => RULES[x.rule][1]).join(' ').replace(/\|/g, '/')} |`));
  L.push('', '## Gizleyin ya da düzeltin', '');
  if (!s.hide_or_fix.length) L.push('Şu anda "blocker" seviyesinde hatası olan araç sahibi ürün yok.');
  else {
    L.push(`Bu ${s.hide_or_fix.length} ürün böyle satılmamalı. Düzelene kadar gizleyin.`, '', '| Ürün kodu | Başlık | Fiyat | Sorun |', '|---|---|---:|---|');
    for (const f of s.hide_or_fix.slice(0, 100)) L.push(`| ${f.articleCode ?? f.slug} | ${f.titleNl.replace(/\|/g, '/')} | ${eur(f.price)} | ${f.findings.map((x: any) => RULES[x.rule][1]).join(' ').replace(/\|/g, '/')} |`);
  }
  L.push('', '## Atölye stoku (kısa)', '', `${s.workshop_count} atölye ürünü var. Bunlar müşteriye gösterilmeyen stoktur, o yüzden sadece sayıları verilir.`, '');
  for (const r of active.filter((x: any) => x.workshop > 0).sort((a: any, b: any) => b.workshop - a.workshop).slice(0, 8)) L.push(`- ${r.rule}: ${r.workshop} ürün`);
  L.push('', '## Eşikler', '', Object.entries(s.thresholds).map(([k, v]) => `${k}=${v}`).join(', '), '');
  return L.join('\n');
}

async function main() {
  const all = process.argv.includes('--all');
  const { getShopProducts } = await import('../src/lib/shopCatalog.ts');
  const { isConsumerProduct } = await import('../src/lib/focus.ts');
  const products = await getShopProducts(all ? 'all' : 'public');
  const audit = auditCatalog(products, isConsumerProduct);
  const generatedAt = new Date().toISOString();
  const summary = summarize(audit, generatedAt);
  const reports = fileURLToPath(new URL('../reports/', import.meta.url));
  mkdirSync(reports, { recursive: true });

  const products_ = audit.rows.filter((r: any) => r.findings.length).map((r: any) => ({ ...info(r), findings: r.findings.map((f: any) => ({ rule: f.rule, severity: f.severity, detail: f.detail, systemic: audit.systemic.has(f.rule) })) }));
  writeFileSync(`${reports}catalog-audit.json`, JSON.stringify({ ...summary, products: products_ }, null, 1));

  const csv = [['article_code', 'title', 'category', 'severity', 'rule', 'detail', 'url_path', 'consumer', 'in_stock'].join(',')];
  for (const r of audit.rows) for (const f of r.findings) {
    if (audit.systemic.has(f.rule)) continue; // catalogue-wide, listed once in the report
    const i = info(r);
    csv.push([i.articleCode, i.titleNl, i.category, f.severity, f.rule, f.detail, i.urlPath, i.consumer ? 'ja' : 'hayır', i.inStock ? 'ja' : 'hayır'].map(csvCell).join(','));
  }
  writeFileSync(`${reports}catalog-audit.csv`, `﻿${csv.join('\n')}\n`); // BOM so Excel reads the accents
  writeFileSync(`${reports}catalog-audit.md`, markdown(summary));

  const top = summary.rules.filter((r: any) => !r.systemic).sort((a: any, b: any) => b.consumer - a.consumer).slice(0, 3);
  console.log(`Katalog denetimi: ${summary.product_count} ürün, ${summary.consumer_count} tanesi araç sahibi ürünü.`);
  console.log(`Hazır (hatasız): ${summary.ready_count} (%${Math.round((summary.ready_count / Math.max(1, summary.consumer_count)) * 100)}).`);
  console.log(`Gizlenmesi gereken (blocker): ${summary.hide_or_fix.length}. Önce düzeltilecek: ${summary.fix_first.length}.`);
  console.log(`Her ürünü ilgilendiren konular: ${summary.systemic_rules.join(', ') || 'yok'}.`);
  console.log('En büyük sorunlar:');
  for (const r of top) console.log(`  ${r.rule}: ${r.consumer} ürün`);
  console.log('Dosyalar: reports/catalog-audit.md, .csv, .json');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
