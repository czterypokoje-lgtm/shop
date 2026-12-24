'use client';

import React, { useId, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { withBase } from '@/lib/base';
import { COUPON_AMOUNT, COUPON_CONSENT_TEXT, COUPON_TERMS, couponEmailSnapshot, saveCouponEmail, subscribeCoupon } from '@/lib/coupon';
import { track } from '@/lib/track';
import styles from './CouponSignup.module.css';

/** Where the offer would be in the way: paying, an order's own pages, unsubscribing. A product page has its own copy. */
export const NOT_ON = /^\/(afrekenen|bedankt|bestelling|afmelden|review|herroepen|product|vakhandel|account)(\/|$)/;

/**
 * "€5 korting" for an e-mail address. A block in the page, and once in the welcome card (WelcomePrompt).
 * The code comes by mail only. The address stays in this browser, so the checkout
 * can fill it in. Mailing more than the code needs the box below the button, which starts unticked.
 */
export default function CouponSignup({ place = 'product' }: { place?: 'product' | 'band' | 'popup' }) {
  const id = useId();
  const path = usePathname();
  const sentTo = useSyncExternalStore(subscribeCoupon, couponEmailSnapshot, () => null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (place === 'band' && NOT_ON.test(path)) return null;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get('email') ?? '').trim();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(withBase('/api/korting'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, company: fd.get('company'), marketing: fd.get('marketing') === 'yes' }),
      });
      const json = await res.json();
      if (!res.ok) { setError(json.error ?? 'Het lukt nu niet. Probeer het later opnieuw.'); return; }
      saveCouponEmail(email);
      track('coupon_signup', { placement: place });
    } catch {
      setError('Netwerkfout. Controleer uw verbinding en probeer het opnieuw.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={place === 'band' ? styles.band : styles.box} aria-labelledby={`${id}-t`}>
      <div className={styles.inner}>
        <div className={styles.text}>
          <h2 id={`${id}-t`} className={styles.title}>€{COUPON_AMOUNT} korting op uw bestelling</h2>
          <p className={styles.terms}>{COUPON_TERMS}</p>
        </div>

        {sentTo ? (
          <div className={styles.done} role="status">
            <span>Kijk in uw mailbox</span>
            <p>Wij sturen uw code naar {sentTo}. Vul hem in bij het afrekenen, met hetzelfde e-mailadres. Niets ontvangen? Kijk ook bij ongewenste e-mail.</p>
            <button type="button" className={styles.again} onClick={() => saveCouponEmail('')}>Ander e-mailadres gebruiken</button>
          </div>
        ) : (
          <form onSubmit={submit} className={styles.form}>
            <div className={styles.row}>
              <label htmlFor={`${id}-e`} className={styles.label}>Uw e-mailadres</label>
              <input id={`${id}-e`} name="email" type="email" required autoComplete="email" placeholder="naam@voorbeeld.nl" className={styles.field} />
              <button type="submit" disabled={busy} className={styles.button}>{busy ? 'Bezig…' : `Ja, ik wil €${COUPON_AMOUNT} korting`}</button>
            </div>
            {/* Honeypot: hidden from people, tempting to bots. */}
            <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" className={styles.honeypot} />
            {error && <p role="alert" className={styles.error}>{error}</p>}
            {/* Never pre-tick this, and never make the code depend on it (Telecommunicatiewet 11.7). */}
            <label className={`${styles.consent} ${styles.optIn}`}>
              <input type="checkbox" name="marketing" value="yes" />
              <span>{COUPON_CONSENT_TEXT}</span>
            </label>
            <p className={styles.consent}>Wij gebruiken uw adres om de code te sturen. <Link href="/privacybeleid">Privacybeleid</Link></p>
          </form>
        )}
      </div>
    </section>
  );
}
