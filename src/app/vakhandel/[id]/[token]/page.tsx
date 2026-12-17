import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { accountById, officeTokenValid, TRADE_APPROVED, TRADE_REFUSED, tradeCode } from '@/lib/tradeAccount';
import { TRADE_FROM, TRADE_PERCENT } from '@/lib/trade';
import DecideForm from '../../DecideForm';

export const metadata: Metadata = { title: { absolute: 'Vakhandelaccount | Autosleutel24' }, robots: { index: false, follow: false }, referrer: 'no-referrer' };
export const dynamic = 'force-dynamic';

/** For the office only: one application, behind the signed link in its mail. */
export default async function TradeDecisionPage({ params }: { params: Promise<{ id: string; token: string }> }) {
  const { id, token } = await params;
  if (!officeTokenValid(id, token)) notFound();
  const a = await accountById(id);
  if (!a) notFound();
  const approved = a.service === TRADE_APPROVED;
  const rows: [string, string][] = [
    ['Status', approved ? 'Goedgekeurd' : a.service === TRADE_REFUSED ? 'Geen toegang' : 'Wacht op uw besluit'],
    ['KvK', a.company.kvk], ['Btw', a.company.btw ?? '—'], ['Naam', a.name ?? '—'], ['E-mail', a.email], ['Telefoon', a.phone ?? '—'],
    ['Aangevraagd', new Date(a.created_at).toLocaleDateString('nl-NL', { timeZone: 'Europe/Amsterdam' })],
    ...(approved ? [['Code', tradeCode(a)] as [string, string]] : []),
  ];
  return (
    <div style={{ maxWidth: 560, margin: '0 auto', padding: '2.5rem 1.25rem 4rem', color: '#0f172a' }}>
      <h1 style={{ fontSize: '1.6rem', fontWeight: 800, overflowWrap: 'anywhere' }}>{a.company.name}</h1>
      <p style={{ color: '#475569', margin: '.4rem 0 1.25rem', lineHeight: 1.6 }}>Vakhandelaccount: tot {TRADE_PERCENT}% korting vanaf €{TRADE_FROM}.</p>
      <dl style={{ display: 'grid', gridTemplateColumns: '8rem minmax(0,1fr)', gap: '.5rem .75rem', margin: '0 0 1rem' }}>
        {rows.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt style={{ color: '#475569' }}>{k}</dt><dd style={{ margin: 0, fontWeight: 600, overflowWrap: 'anywhere' }}>{v}</dd></div>)}
      </dl>
      {a.company.kvk.length === 8 && (
        <p style={{ margin: '0 0 1.5rem' }}><a href={`https://www.kvk.nl/zoeken/?source=all&q=${a.company.kvk}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--shop-accent)', fontWeight: 600 }}>Controleer dit nummer bij de KvK</a></p>
      )}
      <DecideForm id={id} token={token} approved={approved} />
    </div>
  );
}
