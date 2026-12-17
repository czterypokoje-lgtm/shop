'use client';
import { startTransition, useActionState, useEffect, useState } from 'react';
import { applyTrade, type ApplyState } from '@/app/vakhandel/actions';
import { track } from '@/lib/track';
import styles from './QuoteRequest.module.css';

/** The application for a trade account. The office decides; see src/lib/tradeAccount.ts. */
export default function TradeApply() {
  const [state, action, pending] = useActionState<ApplyState, FormData>(applyTrade, { ok: false });
  const [country, setCountry] = useState('NL');
  useEffect(() => { if (state.ok) track('generate_lead', { lead_source: 'vakhandel' }); }, [state.ok]);

  if (state.ok) {
    return (
      <div className={styles.box} role="status" id="aanvragen">
        <h2 className={styles.title}>Aanvraag ontvangen</h2>
        <p>Wij controleren uw bedrijfsgegevens. Na goedkeuring krijgt u uw persoonlijke code per e-mail. Kijk ook bij ongewenste e-mail.</p>
      </div>
    );
  }
  return (
    <form action={action} onSubmit={(e) => {
      // React empties a form after its action; one wrong digit must not cost the customer everything they typed.
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      startTransition(() => action(data));
    }} className={styles.box} id="aanvragen">
      <h2 className={styles.title}>Account aanvragen</h2>
      <p className={styles.lead}>Voor garages, sleutelmakers en autobedrijven met een KvK- of ondernemingsnummer.</p>
      <div className={styles.grid}>
        <label>Bedrijfsnaam *<input name="companyName" required maxLength={120} autoComplete="organization" /></label>
        <label>Land
          <select name="country" value={country} onChange={(e) => setCountry(e.target.value)}><option value="NL">Nederland</option><option value="BE">België</option></select>
        </label>
        <label>{country === 'BE' ? 'Ondernemingsnummer *' : 'KvK-nummer *'}<input name="kvk" required maxLength={20} inputMode="numeric" autoComplete="off" placeholder={country === 'BE' ? '0123.456.789' : '12345678'} /></label>
        <label>Btw-nummer<input name="btw" maxLength={20} autoCapitalize="characters" autoComplete="off" /></label>
        <label>Uw naam *<input name="name" required maxLength={120} autoComplete="name" /></label>
        <label>Telefoon *<input name="phone" type="tel" required maxLength={40} autoComplete="tel" /></label>
        <label className={styles.wide}>E-mail *<input name="email" type="email" required maxLength={160} autoComplete="email" /></label>
      </div>
      <label>Wat bestelt u ongeveer? (optioneel)<textarea name="note" rows={3} maxLength={1000} /></label>
      <input name="website" tabIndex={-1} autoComplete="off" className={styles.hp} aria-hidden="true" />
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <button className={styles.send} disabled={pending}>{pending ? 'Versturen…' : 'Account aanvragen'}</button>
    </form>
  );
}
