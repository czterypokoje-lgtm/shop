'use client';
import { withBase } from '@/lib/base';

import React, { useState, useSyncExternalStore, useCallback, useEffect } from 'react';
import Link from 'next/link';
import styles from './CheckoutForm.module.css';
import {
  readCart, pruneCart,
  priceCart,
  CART_EVENT,
  SERVICE_LABEL,
  SERVICE_NEEDS,
} from '@/lib/cart';
import { formatPrice } from '@/lib/money';
import { inCoreArea, BY_APPOINTMENT_TEXT } from '@/lib/serviceArea';
import { track, tagSession } from '@/lib/track';

type Slim = { slug: string; titleNl: string; price: number | null; image: string | null; category: string | null };

let cache: ReturnType<typeof readCart> = [];
let loaded = false;
function subscribe(cb: () => void) {
  const h = () => { cache = readCart(); loaded = true; cb(); };
  window.addEventListener(CART_EVENT, h);
  return () => window.removeEventListener(CART_EVENT, h);
}
function snapshot() { if (!loaded) { cache = readCart(); loaded = true; } return cache; }
/*
 * The same array every call. A fresh `[]` each time makes React think the
 * store changed on every render — the "getServerSnapshot should be cached"
 * loop, which on a phone reads as a page that never settles.
 */
const EMPTY: ReturnType<typeof readCart> = [];
const serverSnapshot = () => EMPTY;

/**
 * Checkout.
 *
 * Guest checkout only — in this category a customer buys about once a year, so
 * forcing an account before payment costs more orders than it saves.
 *
 * The totals shown here are recalculated on the server before the payment is
 * created; nothing the browser sends can change what is charged.
 */
export default function CheckoutForm({
  products,
  paymentStrip,
}: {
  products: Slim[];
  /** Rendered on the server — the icon list reads the filesystem. */
  paymentStrip?: React.ReactNode;
}) {
  const lines = useSyncExternalStore(subscribe, snapshot, serverSnapshot);

  // Lines for products that are gone would count in the badge but never show here.
  useEffect(() => pruneCart((slug) => products.some((x) => x.slug === slug)), [products]);

  const lookup = useCallback(
    (slug: string) => {
      const p = products.find((x) => x.slug === slug);
      return p ? { titleNl: p.titleNl, price: p.price, image: p.image, category: p.category } : undefined;
    },
    [products]
  );
  const totals = priceCart(lines, lookup);
  const needsTechnician = totals.lines.some((l) => l.service === 'mobile_tech');
  /*
   * Cutting a blade and programming a key both need the vehicle, and both are
   * refused without proof the car is the customer's. Read from the service
   * definition so a service added later cannot skip the question.
   */
  const needsKenteken = totals.lines.some((l) => SERVICE_NEEDS[l.service].kenteken);
  const needsOldKey = totals.lines.some((l) => SERVICE_NEEDS[l.service].oldKey);

  // Funnel: begin_checkout when the form is shown, add_shipping_info on submit, add_payment_info when Mollie opens.
  const funnelItems = () => totals.lines.map((l) => ({ item_id: l.slug, item_name: l.title, item_variant: l.service, quantity: l.quantity, price: Math.round((l.lineTotal / l.quantity) * 100) / 100 }));
  const shown = totals.lines.length > 0;
  useEffect(() => {
    if (shown) { track('begin_checkout', { value: totals.totalInc, items: funnelItems() }); tagSession('step', 'checkout'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [honeypot, setHoneypot] = useState('');
  const [postcode, setPostcode] = useState('');
  const [housenumber, setHousenumber] = useState('');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  /* 'auto' once the register answered, so the customer is told where the
     street came from and can still overrule it. */
  const [addressFrom, setAddressFrom] = useState<'typed' | 'auto'>('typed');

  /*
   * Postcode + huisnummer fills in the street and the town.
   *
   * Four address fields typed by hand, at the last step, on a phone, is where
   * carts are abandoned — and every Dutch shop this customer has used asks
   * for two. The lookup runs against our own /api/adres (the Kadaster's open
   * register behind it), debounced so it does not fire on every keystroke,
   * and it only ever *fills* fields: both stay editable, and a failed or slow
   * lookup leaves the form exactly as it behaved before.
   */
  useEffect(() => {
    const pc = postcode.replace(/\s+/g, '');
    if (!/^[1-9][0-9]{3}[a-zA-Z]{2}$/.test(pc) || !housenumber.trim()) return;
    const t = setTimeout(() => {
      void fetch('/api/adres', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postcode: pc, housenumber }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (!d?.found) return;
          setStreet(d.street);
          setCity(d.city);
          setAddressFrom('auto');
        })
        .catch(() => { /* the customer types it themselves, as before */ });
    }, 500);
    return () => clearTimeout(t);
  }, [postcode, housenumber]);
  const byAppointment = needsTechnician && /^\s*[1-9][0-9]{3}/.test(postcode) && !inCoreArea(postcode);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);

    const fd = new FormData(e.currentTarget);
    track('add_shipping_info', { value: totals.totalInc, needs_technician: needsTechnician, items: funnelItems() });
    try {
      const res = await fetch(withBase('/api/checkout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lines,
          company: honeypot,
          name: fd.get('name'),
          email: fd.get('email'),
          phone: fd.get('phone'),
          street: `${fd.get('street') ?? ''} ${fd.get('housenumber') ?? ''}`.trim(),
          postcode: fd.get('postcode'),
          city: fd.get('city'),
          kenteken: fd.get('kenteken'),
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        track('checkout_error', { reason: String(json.mollie ?? json.error ?? res.status).slice(0, 100), status: res.status });
        tagSession('checkout_error', res.status);
        setError(json.mollie ? `${json.error} (${json.mollie})` : (json.error ?? 'Er ging iets mis. Probeer het opnieuw.'));
        setBusy(false);
        return;
      }
      if (json.checkoutUrl) {
        // The basket is cleared on /bedankt once Mollie says paid, so a
        // cancelled payment comes back to a full basket.
        track('add_payment_info', { value: totals.totalInc, payment_type: 'mollie', items: funnelItems() });
        window.location.href = json.checkoutUrl;
        return;
      }
      track('checkout_error', { reason: 'no_checkout_url' });
      setError('De betaling kon niet worden gestart.');
      setBusy(false);
    } catch {
      track('checkout_error', { reason: 'network' });
      setError('Netwerkfout. Controleer uw verbinding en probeer het opnieuw.');
      setBusy(false);
    }
  }

  if (!totals.lines.length) {
    return (
      <p className={styles.empty}>
        Uw winkelmand is leeg. <Link href="/catalogus">Naar de catalogus</Link>
      </p>
    );
  }

  return (
    <form onSubmit={submit} className={styles.grid}>
      <div className={styles.card}>
        <h2 className={styles.h2}>Uw gegevens</h2>

        <label><span className={styles.label}>Naam *</span><input name="name" required autoComplete="name" className={styles.field} /></label>
        <label><span className={styles.label}>E-mailadres *</span><input name="email" type="email" required autoComplete="email" className={styles.field} /></label>
        <label><span className={styles.label}>Telefoonnummer</span><input name="phone" type="tel" autoComplete="tel" className={styles.field} /></label>

        <div className={styles.pair}>
          <label><span className={styles.label}>Postcode *</span><input name="postcode" required autoComplete="postal-code" placeholder="1011 AB" value={postcode} onChange={(e) => setPostcode(e.target.value)} pattern="\s*[1-9][0-9]{3}\s?[a-zA-Z]{2}\s*" title="Nederlandse postcode, bijv. 1011 AB" className={styles.field} /></label>
          <label><span className={styles.label}>Huisnummer *</span><input name="housenumber" required autoComplete="address-line2" inputMode="text" value={housenumber} onChange={(e) => setHousenumber(e.target.value)} className={styles.field} /></label>
        </div>
        <label><span className={styles.label}>Straat *</span><input name="street" required autoComplete="address-line1" value={street} onChange={(e) => { setStreet(e.target.value); setAddressFrom('typed'); }} className={styles.field} /></label>
        <label><span className={styles.label}>Plaats *</span><input name="city" required autoComplete="address-level2" value={city} onChange={(e) => { setCity(e.target.value); setAddressFrom('typed'); }} className={styles.field} /></label>
        {addressFrom === 'auto' && (
          <p className={styles.small}>Straat en plaats zijn opgezocht bij uw postcode. Klopt er iets niet? Pas het gewoon aan.</p>
        )}

        {needsKenteken && (
          <div className={styles.warn}>
            <p>
              {needsTechnician
                ? 'U heeft gekozen voor een monteurbezoek. Wij hebben uw kenteken nodig om de juiste sleutel voor te bereiden.'
                : 'Voor frezen en overzetten hebben wij uw kenteken nodig — daarmee bepalen wij het juiste sleutelprofiel.'}
            </p>
            <label><span className={styles.label}>Kenteken *</span><input name="kenteken" required placeholder="XX-XXX-X" className={`${styles.field} ${styles.plate}`} /></label>
            <p className={styles.small}>
              Wij werken alleen aan een voertuig als u kunt aantonen dat het van u is. Onze
              monteur vraagt ter plaatse om een legitimatie; bij opsturen vragen wij een kopie
              van het kentekenbewijs.
            </p>
          </div>
        )}

        {byAppointment && (
          <div className={styles.info}>
            <p><strong>Monteur op afspraak.</strong> {BY_APPOINTMENT_TEXT}</p>
          </div>
        )}

        {needsOldKey && (
          <div className={styles.info}>
            <p>
              <strong>U stuurt uw oude sleutel naar ons op.</strong> Na uw betaling ontvangt u
              per e-mail het verzendadres en een korte instructie. Wij zetten de elektronica
              over, frezen de baard en sturen alles binnen twee werkdagen na ontvangst terug —
              verzekerd en met track &amp; trace.
            </p>
          </div>
        )}

        {/* Honeypot — hidden from people, tempting to bots. */}
        <input
          type="text" name="company" value={honeypot} tabIndex={-1} autoComplete="off" aria-hidden="true"
          onChange={(e) => setHoneypot(e.target.value)}
          className={styles.honeypot}
        />

        <p className={styles.terms}>
          Door te bestellen gaat u akkoord met onze{' '}
          <Link href="/algemene-voorwaarden">algemene voorwaarden</Link> en{' '}
          <Link href="/privacybeleid">privacybeleid</Link>. U heeft 14 dagen
          herroepingsrecht (<Link href="/verzending-en-retour#retour">retourneren</Link>) zolang het
          artikel ongebruikt is; een sleutel die is ingeleerd (of waarmee dat is geprobeerd),
          gefreesd, geopend of waarin elektronica is overgezet, levert bij retour niets meer op.
          {totals.lines.some((l) => l.service !== 'product_only') &&
            ' Let op: een sleutel die wij voor u frezen of inleren wordt op maat gemaakt; daarvoor geldt geen herroepingsrecht.'}
        </p>
      </div>

      <aside className={`${styles.card} ${styles.summary}`}>
        <h2 className={styles.h2}>Uw bestelling</h2>

        <ul className={styles.lines}>
          {totals.lines.map((l) => (
            <li key={`${l.slug}-${l.service}`}>
              <span>
                {l.quantity}× {l.title}
                <span className={styles.service}>{SERVICE_LABEL[l.service]}</span>
              </span>
              <span className={styles.amount}>{formatPrice(l.lineTotal)}</span>
            </li>
          ))}
        </ul>

        <dl className={styles.totals}>
          <div><dt>Subtotaal</dt><dd>{formatPrice(totals.subtotalInc)}</dd></div>
          <div><dt>Verzending</dt><dd>{totals.shipping === 0 ? 'Gratis' : formatPrice(totals.shipping)}</dd></div>
          <div className={styles.grand}><dt>Totaal</dt><dd>{formatPrice(totals.totalInc)}</dd></div>
          <div className={styles.vat}><dt>waarvan btw (21%)</dt><dd>{formatPrice(totals.totalVat)}</dd></div>
        </dl>

        {error && <p role="alert" className={styles.error}>{error}</p>}

        {/* BW 6:230v lid 3: the button must say that ordering means paying. */}
        <button type="submit" disabled={busy} className={styles.submit}>
          {busy ? 'Bezig…' : 'Bestellen en betalen'}
        </button>

        <div className={styles.payments}>{paymentStrip}</div>
      </aside>
    </form>
  );
}
