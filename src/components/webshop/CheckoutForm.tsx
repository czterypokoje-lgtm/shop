'use client';
import GoogleRating from './GoogleRating';
import { withBase } from '@/lib/base';

import React, { useState, useCallback, useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import styles from './CheckoutForm.module.css';
import {
  pruneCart, clampCart,
  priceCart,
  SECOND_KEY_PERCENT,
  SERVICE_LABEL,
  SERVICE_NEEDS,
} from '@/lib/cart';
import { shipWait } from '@/lib/services';
import { useCart } from '@/lib/useCart';
import { carName, useCar } from '@/lib/yourCar';
import type { CartProduct } from '@/lib/shopCatalog';
import { COUPON_AMOUNT, couponApplies, couponEmailSnapshot, couponFrom, isPersonalCode, subscribeCoupon } from '@/lib/coupon';
import { formatPrice, type ShipCountry } from '@/lib/money';
import { inCoreArea, BY_APPOINTMENT_TEXT } from '@/lib/serviceArea';
import { rememberBuyer } from '@/lib/googleReviews';
import { track, tagSession } from '@/lib/track';
import { readFirstTouch } from '@/lib/firstTouch';
import { SITE_CONFIG, WHATSAPP_URL } from '@/config/site.config';
import { MARKETING_CONSENT_TEXT } from '@/lib/marketing/consent';
import { ASSURANCES } from '@/lib/assurances';
import DeliveryPromise from './DeliveryPromise';
import TradeNote from './TradeNote';
import GuaranteeNotice from './GuaranteeNotice';
import type { Company } from '@/lib/company';

/** Refusals that are about what is in the basket, so the way out is on the basket page. */
const BASKET_CODES = new Set(['empty_basket', 'service_not_offered', 'no_valid_products', 'loose_battery_alone', 'no_technician_be']);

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
  company,
}: {
  products: CartProduct[];
  /** Rendered on the server — the icon list reads the filesystem. */
  paymentStrip?: React.ReactNode;
  /** Of the trade account that is logged in; fills in the company fields. */
  company?: Company;
}) {
  const lines = useCart();
  const car = useCar();

  // Lines for products that are gone would count in the badge but never show here.
  useEffect(() => pruneCart((slug) => products.some((x) => x.slug === slug && x.price != null)), [products]);
  // Someone who lands here straight from an old tab gets the same stock cap as the basket page.
  useEffect(() => clampCart((slug) => products.find((x) => x.slug === slug)?.stock), [products, lines]);

  const lookup = useCallback(
    (slug: string) => {
      const p = products.find((x) => x.slug === slug);
      return p ? { titleNl: p.titleNl, price: p.price, image: p.image, category: p.category, trade: p.trade } : undefined;
    },
    [products]
  );
  const [country, setCountry] = useState<ShipCountry>('NL');
  /*
   * The discount code. It belongs to one e-mail address, so it is checked with
   * the address in the form, and changing that address takes it off again.
   * Someone who asked for the code in this browser finds the address filled in.
   */
  const sentTo = useSyncExternalStore(subscribeCoupon, couponEmailSnapshot, () => null);
  const [typedEmail, setEmail] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const email = typedEmail ?? sentTo ?? '';
  const [applied, setApplied] = useState<{ email: string; code: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  const before = priceCart(lines, lookup, country);
  const enough = couponApplies(before.subtotalInc, applied?.code ?? code);
  const couponOn = enough && !before.trade && !!applied && (isPersonalCode(applied.code) || applied.email === email.trim().toLowerCase());
  const totals = couponOn ? priceCart(lines, lookup, country, COUPON_AMOUNT) : before;

  async function applyCode(mail: string, value: string) {
    if (!mail.trim() && !isPersonalCode(value)) { setCodeError('Vul eerst hierboven uw e-mailadres in: de code hoort bij dat adres.'); return; }
    setChecking(true);
    setCodeError(null);
    try {
      const res = await fetch(withBase('/api/korting/controle'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: mail, code: value }) });
      if (res.ok) setApplied({ email: mail.trim().toLowerCase(), code: value });
      else setCodeError((await res.json()).error ?? 'De code kon niet worden gecontroleerd.');
    } catch {
      setCodeError('De code kon niet worden gecontroleerd. Probeer het opnieuw.');
    } finally {
      setChecking(false);
    }
  }

  const needsTechnician = totals.lines.some((l) => l.service === 'mobile_tech');
  /*
   * Cutting a blade and programming a key both need the vehicle, and both are
   * refused without proof the car is the customer's. Read from the service
   * definition so a service added later cannot skip the question.
   */
  const needsKenteken = totals.lines.some((l) => SERVICE_NEEDS[l.service].kenteken);
  const needsOldKey = totals.lines.some((l) => SERVICE_NEEDS[l.service].oldKey);
  const needsCut = totals.lines.some((l) => SERVICE_NEEDS[l.service].cut);
  // What the order API will refuse. Said before the form is filled in, not after "Bestellen en betalen".
  const soldOut = totals.lines.filter((l) => { const p = products.find((x) => x.slug === l.slug); return !!p && (p.inStock === false || p.stock === 0); });

  // Funnel: begin_checkout when the form is shown, add_shipping_info on submit, add_payment_info when Mollie opens.
  const funnelItems = () => totals.lines.map((l) => ({ item_id: l.slug, item_name: l.title, item_variant: l.service, quantity: l.quantity, price: Math.round((l.lineTotal / l.quantity) * 100) / 100 }));
  const shown = totals.lines.length > 0;
  useEffect(() => {
    if (shown) { track('begin_checkout', { value: totals.totalInc, items: funnelItems() }); tagSession('step', 'checkout'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A 409 is about the basket, not the form: the way out is on another page.
  const [basketError, setBasketError] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  // Back from the bank with the browser's back button: the page returns as it was left, with the button still on "Bezig…".
  useEffect(() => {
    const back = (e: PageTransitionEvent) => { if (e.persisted) setBusy(false); };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);
  const [business, setBusiness] = useState(Boolean(company));
  const [postcode, setPostcode] = useState('');
  const [housenumber, setHousenumber] = useState('');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  // 'auto' once the register answered, so the customer is told where the street came from and can still overrule it.
  const [addressFrom, setAddressFrom] = useState<'typed' | 'auto'>('typed');

  /*
   * Postcode + huisnummer fills in the street and the town, like every Dutch
   * shop. /api/adres proxies the Kadaster's open register. Debounced, and it
   * only ever fills: both fields stay editable, and a failed or slow lookup
   * leaves the form as it was. withBase, or under /webshop the call 404s.
   */
  useEffect(() => {
    const pc = postcode.replace(/\s+/g, '');
    if (!/^[1-9][0-9]{3}[a-zA-Z]{2}$/.test(pc) || !/^[0-9]/.test(housenumber.trim())) return;
    const t = setTimeout(() => {
      fetch(withBase('/api/adres'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ postcode: pc, housenumber: housenumber.trim() }) })
        .then((r) => r.json())
        .then((d) => { if (d?.found) { setStreet(d.street); setCity(d.city); setAddressFrom('auto'); } })
        .catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [postcode, housenumber]);
  const noTechnicianHere = needsTechnician && country === 'BE';
  const byAppointment = needsTechnician && country === 'NL' && /^\s*[1-9][0-9]{3}/.test(postcode) && !inCoreArea(postcode);

  // The reason goes to Clarity too: there it can be filtered next to the recording, in GA4 it needs its own dimension first.
  function failed(reason: string, status?: number) {
    track('checkout_error', { reason, status });
    tagSession('checkout_error', reason);
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    /*
     * A code that is filled in but not taken off would be paid for by somebody
     * who thinks he has it, so that stops the order: but only when the code
     * could have applied. Below the minimum it cannot, the note under the field
     * says so in as many words and the total on screen is the full price. That
     * case used to stop the order as well, and the only way on was to empty the
     * field: with an average basket well under the minimum, most people who
     * came with the welcome code hit that wall on the last step.
     */
    if (code.trim() && !couponOn && !before.trade) {
      if (enough) {
        failed('coupon_not_applied');
        setError('Uw kortingscode is nog niet toegepast. Klik op "Toepassen" of maak het veld leeg.');
        return;
      }
      // Not an error any more, but worth counting: how many orders come in below the minimum with a code in hand.
      track('coupon_below_minimum', { value: before.subtotalInc });
    }
    setBusy(true);
    setError(null);
    setBasketError(false);

    const fd = new FormData(e.currentTarget);
    track('add_shipping_info', { value: totals.totalInc, needs_technician: needsTechnician, items: funnelItems() });
    try {
      const res = await fetch(withBase('/api/checkout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lines,
          company: honeypot,
          business: business ? { name: fd.get('companyName'), kvk: fd.get('companyKvk'), btw: fd.get('companyBtw'), reference: fd.get('companyReference') } : undefined,
          coupon: couponOn ? applied?.code : undefined,
          // What this page showed. The server decides for itself and stops when the two differ.
          trade: totals.trade,
          // true only when ticked; the server stores consent for nothing else (src/lib/marketing/consent.ts).
          marketingConsent: fd.get('marketingConsent') === 'yes',
          name: fd.get('name'),
          email: fd.get('email'),
          phone: fd.get('phone'),
          street: `${fd.get('street') ?? ''} ${fd.get('housenumber') ?? ''}`.trim(),
          country,
          postcode: fd.get('postcode'),
          city: fd.get('city'),
          kenteken: fd.get('kenteken'),
          keyCode: fd.get('keyCode'),
          // Only there after statistics consent; lets the server report a sale whose buyer never returns from the bank.
          gaClientId: document.cookie.match(/(?:^|; )_ga=GA\d\.\d\.(\d+\.\d+)/)?.[1],
          // Where the visit began (utm, referrer, landing page): empty unless the visitor accepted statistics or marketing.
          attr: readFirstTouch(),
        }),
      });
      // A crashed server answers with a page, not with JSON: that is our fault, not the visitor's connection.
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        failed(String(json.code ?? json.mollie ?? json.error ?? res.status).slice(0, 100), res.status);
        // The payment provider's own wording is for us (it is in the checkout_error event above), not for the buyer.
        setError(json.error ?? 'Er ging iets mis. Probeer het opnieuw.');
        setBasketError(res.status === 409 || BASKET_CODES.has(json.code));
        if (json.code === 'honeypot') setHoneypot(''); // filled by a browser or password manager: the next click goes through
        setBusy(false);
        return;
      }
      if (json.checkoutUrl) {
        // The basket is cleared on /bedankt once Mollie says paid, so a
        // cancelled payment comes back to a full basket.
        track('add_payment_info', { value: totals.totalInc, payment_type: 'mollie', items: funnelItems() });
        rememberBuyer(String(fd.get('email') ?? ''), country);
        window.location.assign(json.checkoutUrl);
        return;
      }
      failed('no_checkout_url');
      setError('De betaling kon niet worden gestart.');
      setBusy(false);
    } catch {
      failed('network');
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
        {/* On a phone the order summary sits below the whole form: say what is being paid before asking for an address. */}
        <p className={styles.recap}>
          <span>{totals.lines.reduce((n, l) => n + l.quantity, 0)} {totals.lines.reduce((n, l) => n + l.quantity, 0) === 1 ? 'artikel' : 'artikelen'} · {totals.shipping === 0 ? 'gratis verzending' : `${formatPrice(totals.shipping)} verzending`}</span>
          <strong>Totaal {formatPrice(totals.totalInc)}</strong>
        </p>

        {soldOut.length > 0 && (
          <div className={styles.warn} role="alert">
            <p>Niet meer op voorraad: {soldOut.map((l) => l.title).join(', ')}.</p>
            <Link href="/winkelmand">Pas uw winkelmand aan</Link>
          </div>
        )}

        <h2 className={styles.h2}>Uw gegevens</h2>

        <label><span className={styles.label}>Naam *</span><input name="name" required autoComplete="name" className={styles.field} /></label>
        <label><span className={styles.label}>E-mailadres *</span><input name="email" type="email" required pattern="[^\s@]+@[^\s@]+\.[^\s@]{2,}" title="Vul uw volledige e-mailadres in, bijv. naam@voorbeeld.nl" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={styles.field} /></label>
        <label><span className={styles.label}>{needsTechnician ? 'Telefoonnummer * (de monteur belt u hierop)' : 'Telefoonnummer'}</span><input name="phone" type="tel" required={needsTechnician} autoComplete="tel" className={styles.field} /></label>

        <label className={styles.consent}>
          <input type="checkbox" checked={business} onChange={(e) => setBusiness(e.target.checked)} />
          <span>Ik bestel als bedrijf (factuur op bedrijfsnaam)</span>
        </label>
        {business && (
          <>
            <label><span className={styles.label}>Bedrijfsnaam *</span><input name="companyName" defaultValue={company?.name} required maxLength={120} autoComplete="organization" className={styles.field} /></label>
            <div className={styles.pair}>
              <label><span className={styles.label}>{country === 'BE' ? 'Ondernemingsnummer *' : 'KvK-nummer *'}</span><input name="companyKvk" defaultValue={company?.kvk} required pattern={country === 'BE' ? '\\s*([Bb][Ee])?[\\s.]*[01]([\\s.]*[0-9]){9}\\s*' : '\\s*[0-9]([\\s.]*[0-9]){7}\\s*'} title={country === 'BE' ? 'Ondernemingsnummer: 10 cijfers, bijv. 0123.456.789' : 'KvK-nummer: 8 cijfers'} maxLength={20} autoComplete="off" inputMode="numeric" placeholder={country === 'BE' ? '0123.456.789' : '12345678'} className={styles.field} /></label>
              <label><span className={styles.label}>Btw-nummer</span><input name="companyBtw" defaultValue={company?.btw ?? undefined} maxLength={20} autoComplete="off" autoCapitalize="characters" placeholder={country === 'BE' ? 'BE0123456789' : 'NL123456789B01'} className={styles.field} /></label>
            </div>
            <label><span className={styles.label}>Uw referentie (komt op de factuur)</span><input name="companyReference" maxLength={60} autoComplete="off" className={styles.field} /></label>
          </>
        )}

        <label><span className={styles.label}>Land *</span>
          <select name="country" autoComplete="country" value={country} onChange={(e) => setCountry(e.target.value === 'BE' ? 'BE' : 'NL')} className={styles.field}>
            <option value="NL">Nederland</option>
            <option value="BE">België</option>
          </select>
        </label>
        {noTechnicianHere && (
          <div className={styles.warn} role="alert">
            <p>Onze monteur komt alleen in Nederland. Kies het product zonder monteur om in België te bestellen.</p>
            <Link href="/winkelmand">Pas uw winkelmand aan</Link>
          </div>
        )}
        <div className={styles.pair}>
          <label><span className={styles.label}>Postcode *</span><input name="postcode" required autoComplete="postal-code" placeholder={country === 'BE' ? '2000' : '1011 AB'} value={postcode} onChange={(e) => setPostcode(e.target.value)} pattern={country === 'BE' ? '\\s*[1-9][0-9]{3}\\s*' : '\\s*[1-9][0-9]{3}\\s?[a-zA-Z]{2}\\s*'} title={country === 'BE' ? 'Belgische postcode, bijv. 2000' : 'Nederlandse postcode, bijv. 1011 AB'} className={styles.field} /></label>
          {/* Browser autofill puts "Kapelstraat 9c" in the street and leaves this empty; then it must not block the order. */}
          <label><span className={styles.label}>Huisnummer *</span><input name="housenumber" required={!/\d/.test(street)} autoComplete="off" inputMode="text" placeholder="12 A" value={housenumber} onChange={(e) => setHousenumber(e.target.value)} className={styles.field} /></label>
        </div>
        <label><span className={styles.label}>Straat *</span><input name="street" required autoComplete="address-line1" value={street} onChange={(e) => { setStreet(e.target.value); setAddressFrom('typed'); }} className={styles.field} /></label>
        <label><span className={styles.label}>Plaats *</span><input name="city" required autoComplete="address-level2" value={city} onChange={(e) => { setCity(e.target.value); setAddressFrom('typed'); }} className={styles.field} /></label>
        {addressFrom === 'auto' && <p className={styles.small}>Straat en plaats zijn opgezocht bij uw postcode. Klopt er iets niet? Pas het gewoon aan.</p>}

        {needsKenteken && (
          <div className={styles.warn}>
            <p>
              {needsTechnician
                ? 'U heeft gekozen voor een monteurbezoek. Wij hebben uw kenteken nodig om de juiste sleutel voor te bereiden.'
                : needsCut
                  ? 'Voor frezen hebben wij uw sleutelcode nodig: die staat op de security card bij de autopapieren, of de dealer zoekt hem voor u op met uw kenteken. Uit het kenteken alleen kunnen wij de code niet halen; daarmee controleren wij het sleutelprofiel.'
                  : 'Voor overzetten of repareren hebben wij uw kenteken nodig — daarmee bepalen wij het juiste sleutelprofiel.'}
            </p>
            <label><span className={styles.label}>Kenteken *</span><input key={car?.plate} name="kenteken" required defaultValue={car?.plate} placeholder="XX-XXX-X" className={`${styles.field} ${styles.plate}`} /></label>
            {car?.plate && <p className={styles.small}>Overgenomen van uw zoekopdracht: {carName(car)}. Andere auto? Pas het kenteken aan.</p>}
            {needsCut && (
              <label><span className={styles.label}>Sleutelcode *</span><input name="keyCode" required autoComplete="off" maxLength={40} placeholder="bijv. HU66-1234 of N123456" className={styles.field} /></label>
            )}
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
              per e-mail het verzendadres en een korte instructie. Wij {totals.lines.some((l) => l.service.startsWith('repair')) && 'repareren uw sleutel, '}zetten de elektronica
              over{needsCut ? ', frezen de baard' : ''} en sturen alles binnen twee werkdagen na
              ontvangst terug. De verzendkosten voor het opsturen van uw oude sleutel betaalt u zelf.
            </p>
          </div>
        )}

        {/* Honeypot — hidden from people, tempting to bots. Not called "company": a browser fills that in by itself and the order would be dropped. */}
        <input
          type="text" name="website" value={honeypot} tabIndex={-1} autoComplete="off" aria-hidden="true"
          onChange={(e) => setHoneypot(e.target.value)}
          className={styles.honeypot}
        />

        {/* Optional and unticked: marketing mail needs consent given freely (Telecommunicatiewet 11.7). Never pre-tick this. */}
        <label className={styles.consent}>
          <input type="checkbox" name="marketingConsent" value="yes" />
          <span>{MARKETING_CONSENT_TEXT}</span>
        </label>

        <p className={styles.terms}>
          U koopt van {SITE_CONFIG.fullName} (KvK {SITE_CONFIG.kvk}). Door te bestellen gaat u akkoord met onze{' '}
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
                <span className={styles.service}>{SERVICE_LABEL[l.service]}{l.discount > 0 && ` · ${SECOND_KEY_PERCENT}% korting op de tweede`}</span>
              </span>
              <span className={styles.amount}>{formatPrice(l.lineTotal)}</span>
            </li>
          ))}
        </ul>

        <TradeNote totals={totals} />

        {!totals.trade && <div className={styles.coupon}>
          <label htmlFor="checkout-coupon" className={styles.label}>Kortingscode</label>
          {couponOn ? (
            <p className={styles.couponOn} role="status">
              <span><b>{applied?.code}</b> toegepast</span>
              <button type="button" onClick={() => { setApplied(null); setCode(''); }}>Verwijderen</button>
            </p>
          ) : (
            <>
              <span className={styles.couponRow}>
                {/* Enter in this field must check the code, not order and pay. */}
                <input id="checkout-coupon" value={code} maxLength={40} autoComplete="off" autoCapitalize="characters" className={styles.field}
                  onChange={(e) => { setCode(e.target.value); setCodeError(null); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (code.trim() && enough) void applyCode(email, code); } }} />
                <button type="button" disabled={checking || !enough || !code.trim()} onClick={() => void applyCode(email, code)}>{checking ? 'Bezig…' : 'Toepassen'}</button>
              </span>
              {!enough && code.trim() && <p className={styles.couponNote} role="status">Uw code geldt vanaf {formatPrice(couponFrom(code))} (nog {formatPrice(couponFrom(code) - before.subtotalInc)} te gaan) en wordt bij deze bestelling niet toegepast. U kunt gewoon bestellen: u betaalt het totaal hieronder, zonder korting.</p>}
              {!enough && !code.trim() && sentTo && <p className={styles.couponNote}>Geldig vanaf {formatPrice(couponFrom(code))}: nog {formatPrice(couponFrom(code) - before.subtotalInc)} te gaan.</p>}
              {enough && sentTo && !code && <p className={styles.couponNote}>Uw code staat in de e-mail die wij u stuurden.</p>}
              {codeError && <p role="alert" className={styles.couponError}>{codeError}</p>}
            </>
          )}
        </div>}

        <dl className={styles.totals}>
          <div><dt>Subtotaal</dt><dd>{formatPrice(totals.subtotalInc)}</dd></div>
          <div><dt>Verzending</dt><dd>{totals.shipping === 0 ? 'Gratis' : formatPrice(totals.shipping)}</dd></div>
          {couponOn && <div className={styles.saved}><dt>Kortingscode</dt><dd>− {formatPrice(COUPON_AMOUNT)}</dd></div>}
          <div className={styles.grand}><dt>Totaal</dt><dd>{formatPrice(totals.totalInc)}</dd></div>
          {(totals.discountInc > 0 || couponOn) && <div className={styles.saved}><dt>U bespaart</dt><dd>{formatPrice(totals.discountInc + (couponOn ? COUPON_AMOUNT : 0))}</dd></div>}
          <div className={styles.vat}><dt>waarvan btw (21%)</dt><dd>{formatPrice(totals.totalVat)}</dd></div>
        </dl>

        {error && (
          <p role="alert" className={styles.error}>
            {error}
            {basketError && <> <Link href="/winkelmand">Naar de winkelmand</Link></>}
          </p>
        )}

        {/* The EU notice has to be seen before the order is placed. */}
        <GuaranteeNotice />

        {/* BW 6:230v lid 3: the button must say that ordering means paying. */}
        <button type="submit" disabled={busy || soldOut.length > 0 || noTechnicianHere} className={styles.submit}>
          {busy ? 'Bezig…' : 'Bestellen en betalen'}
        </button>
        <GoogleRating />

        {/* The same four promises as in the buy box, repeated where doubt peaks; the delivery one as a date. */}
        <ul className={styles.assurances}>
          {ASSURANCES.map(([label, path]) => (
            <li key={label}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d={path} /></svg>
              {label.startsWith('Levertijd') ? <DeliveryPromise inStock={soldOut.length === 0} wait={shipWait(totals.lines.map((l) => l.service))} /> : label}
            </li>
          ))}
        </ul>

        <p className={styles.help}>
          Vragen? Bel <a href={`tel:${SITE_CONFIG.phoneTel}`}>{SITE_CONFIG.phone}</a> of{' '}
          <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">stuur een WhatsApp</a>.
        </p>

        <div className={styles.payments}>{paymentStrip}</div>
      </aside>
    </form>
  );
}
