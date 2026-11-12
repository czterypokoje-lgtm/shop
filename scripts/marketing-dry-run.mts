/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck — a Node script (node:module hooks, .ts imports the app's tsconfig does not model); run, not compiled.
//
// node scripts/marketing-dry-run.mts                      the fixture (scripts/fixtures/marketing-snapshot.json)
// node scripts/marketing-dry-run.mts --input export.json  a real export in the same shape (see docs/email-marketing.md)
// node scripts/marketing-dry-run.mts --mails              also print every mail that would go out
// node scripts/marketing-dry-run.mts --now 2026-12-01     plan for another day
//
// Who would get which marketing mail today, and why everybody else would not.
// It cannot send: it imports only the pure planner (src/lib/marketing/flows.ts),
// never the runner, the mailer or the database, and it replaces fetch with a
// function that throws, so any network call would stop the script.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    const withExt = (s: string) => (/\.(ts|tsx|mts|js|mjs|jsx|json)$/.test(s) ? s : `${s}.ts`);
    if (specifier.startsWith('@/')) return nextResolve(new URL(`../src/${withExt(specifier.slice(2))}`, import.meta.url).href, context);
    if (specifier.startsWith('./') && context.parentURL?.includes('/src/')) return nextResolve(withExt(specifier), context);
    return nextResolve(specifier, context);
  },
});

globalThis.fetch = () => { throw new Error('marketing-dry-run must not make network calls'); };

const { planMarketing, FLOW_IDS } = await import('../src/lib/marketing/flows.ts');

const arg = (name: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const input = arg('--input') ?? new URL('./fixtures/marketing-snapshot.json', import.meta.url).pathname;
const raw = JSON.parse(readFileSync(input, 'utf8'));
const now = new Date(arg('--now') ?? raw.now ?? Date.now());

/* Product → category, from the generated catalogue (npm run catalog). Without it, b-flows find nothing. */
let categoryOf: (slug: string) => string | null = () => null;
try {
  const catalog = JSON.parse(readFileSync(new URL('../src/lib/catalog.json', import.meta.url), 'utf8'));
  const bySlug = new Map<string, string>();
  for (const p of catalog.products) for (const s of [p.urlSlug, p.slug, p.supplierSlug]) if (s) bySlug.set(s, p.category);
  categoryOf = (slug) => bySlug.get(slug) ?? null;
} catch {
  console.warn('! src/lib/catalog.json missing (run: npm run catalog) — spare-key and battery flows will find nothing\n');
}

const site = 'https://www.autosleutel24.nl/webshop';
const decisions = planMarketing(
  { now, orders: raw.orders ?? [], leads: raw.leads ?? [], reviewedOrderIds: raw.reviewedOrderIds ?? [], suppressions: raw.suppressions ?? [], sends: raw.sends ?? [] },
  {
    categoryOf,
    // A stand-in so the links can be shown; real links are signed with MARKETING_LINK_SECRET on the server.
    linkSecret: 'dry-run-example-secret-not-used-in-production',
    reviewUrl: (id) => `${site}/review/${id}/<voorbeeld>`,
    siteUrl: site,
  }
);

const pad = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s.padEnd(n));
const row = (d) => `  ${pad(d.flow, 15)} ${pad(d.email, 26)} ${pad(d.ref, 40)} ${d.reason}`;

console.log(`Dry run for ${now.toISOString().slice(0, 10)} — input: ${input}`);
console.log('Nothing is sent. Turning the flows on is a separate decision (MARKETING_MAIL_ENABLED, MARKETING_FLOWS).\n');

const send = decisions.filter((d) => d.status === 'send');
const skip = decisions.filter((d) => d.status === 'skip');
const later = decisions.filter((d) => d.status === 'later');

console.log(`WOULD SEND today (${send.length}):`);
console.log(send.length ? send.map(row).join('\n') : '  — nobody');
console.log(`\nDUE BUT STOPPED (${skip.length}):`);
console.log(skip.length ? skip.map(row).join('\n') : '  — none');
console.log(`\nNOT DUE / ALREADY HANDLED (${later.length}):`);
console.log(later.length ? later.map(row).join('\n') : '  — none');

console.log('\nPer flow (send / stopped / later):');
for (const f of FLOW_IDS) {
  const n = (s) => decisions.filter((d) => d.flow === f && d.status === s).length;
  console.log(`  ${pad(f, 15)} ${n('send')} / ${n('skip')} / ${n('later')}`);
}

if (process.argv.includes('--mails')) {
  for (const d of send) {
    console.log(`\n${'═'.repeat(72)}\n${d.flow} → ${d.mail.to}\nOnderwerp: ${d.mail.subject}\n${'─'.repeat(72)}\n${d.mail.text}`);
  }
}
