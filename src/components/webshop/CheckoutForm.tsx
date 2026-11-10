'use client';
import { withBase } from '@/lib/base';

import React, { useState, useSyncExternalStore, useCallback, useEffect, useRef } from 'react';
import Link from 'next/link';
import styles from './CheckoutForm.module.css';
import {
  readCart, pruneCart,
  priceCart,
  CART_EVENT,
  SERVICE_LABEL,
  SERVICE_NEEDS,
} from '@/lib/cart';
import { formatPrice, FREE_SHIPPING_FROM } from '@/lib/money';
import { inCoreArea, BY_APPOINTMENT_TEXT } from '@/lib/serviceArea';
import { track, tagSession } from '@/lib/track';
import { SITE_CONFIG } from '@/config/site.config';
import { readFitmentNote, describeCar, type FitmentNote } from '@/lib/fitmentNote';
import {
  STEP_ORDER, STEP_TITLE, STEP_SHORT, STEP_FIELDS,
  validateField, validateStep, firstInvalidStep, buildPayload,
  type StepId, type FieldName, type FieldErrors,
} from '@/lib/checkoutSteps';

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

/*
 * The remembered car, read the same way as the basket: localStorage does not
 * exist during SSR, and an effect + setState here is a cascading render. It is
 * written on a product page, so nothing can change it while checkout is open —
 * hence a no-op subscribe and one cached read.
 */
let carCache: FitmentNote | null | undefined;
const carSubscribe = () => () => {};
const carSnapshot = () => {
  if (carCache === undefined) carCache = readFitmentNote();
  return carCache;
};
const carServer = () => null;

/**
 * Checkout, in three steps.
 *
 * Guest checkout only — in this category a customer buys about once a year, so
 * forcing an account before payment costs more orders than it saves.
 *
 * The totals shown here are recalculated on the server before the payment is
 * created; nothing the browser sends can change what is charged.
 *
 * Why every field stays mounted
 * -----------------------------
 * All three steps live inside one <form>; the inactive ones are `hidden`
 * rather than unmounted. Three things fall out of that for free, and all three
 * were worth more than the tidier-looking alternative:
 *
 *  1. The request body is still `new FormData(form)` read by the one
 *     buildPayload() in src/lib/checkoutSteps.ts, so a step layer cannot
 *     quietly change what the order API receives.
 *  2. Going back and forward keeps every character, because the inputs are
 *     never destroyed. No mirrored copy of the form in React state that can
 *     drift away from the DOM.
 *  3. The browser sees one address block and autofills it in one go.
 *
 * The form carries noValidate and validates through validateStep() instead.
 * With hidden fields in the DOM, native validation deadlocks: the browser
 * refuses to submit a form holding an invalid control it cannot focus, and
 * does it silently. One validator, in Dutch, next to the field it is about.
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
  const madeToOrder = totals.lines.some((l) => l.service !== 'product_only');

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

  /*
   * The car the fitment widget last checked, if any. Shown on every step, so
   * the answer to "does this actually fit my car" stays on screen while the
   * customer is being asked for their address and their money.
   */
  const car = useSyncExternalStore(carSubscribe, carSnapshot, carServer);

  const byAppointment = needsTechnician && /^\s*[1-9][0-9]{3}/.test(postcode) && !inCoreArea(postcode);

  /* ── the step machine ─────────────────────────────────────────────────── */

  const [step, setStep] = useState<StepId>('contact');
  const [errors, setErrors] = useState<FieldErrors>({});
  /*
   * What the review step shows, snapshotted the moment the customer advances
   * onto it. Reading the inputs during render would make the render depend on
   * a ref, and would be wrong the one time it mattered.
   */
  const [review, setReview] = useState<Partial<Record<FieldName, string>>>({});
  /** Set when an advance was refused, so the summary is only read out then. */
  const [blocked, setBlocked] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(false);

  const index = STEP_ORDER.indexOf(step);
  const isLast = index === STEP_ORDER.length - 1;
  const ctx = { needsKenteken };

  /** Reads the live DOM, so autofilled values are seen without an onChange. */
  const readFields = useCallback((): Partial<Record<FieldName, string>> => {
    const form = formRef.current;
    if (!form) return {};
    const out: Partial<Record<FieldName, string>> = {};
    for (const names of Object.values(STEP_FIELDS)) {
      for (const name of names) {
        const el = form.elements.namedItem(name);
        out[name] = el instanceof HTMLInputElement ? el.value : '';
      }
    }
    return out;
  }, []);

  /*
   * Focus lands on the new step's heading, and the animation is restarted by
   * hand: the panels are never unmounted, so React gives CSS no new element to
   * animate. Forcing a reflow between removing and adding the class is the
   * plain way to replay it.
   */
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    const h = headingRef.current;
    if (!h) return;
    h.focus();
    const panel = h.closest<HTMLElement>(`.${styles.panel}`);
    if (panel) {
      panel.classList.remove(styles.enter);
      void panel.offsetWidth;
      panel.classList.add(styles.enter);
    }
  }, [step]);

  function go(to: StepId) {
    setErrors({});
    setBlocked(false);
    setStep(to);
  }

  function next() {
    const found = validateStep(step, readFields(), ctx);
    if (Object.keys(found).length) {
      setErrors(found);
      setBlocked(true);
      // The first field that still needs something, not the top of the form.
      const first = STEP_FIELDS[step].find((n) => found[n]);
      if (first) formRef.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
      return;
    }
    const to = STEP_ORDER[Math.min(index + 1, STEP_ORDER.length - 1)];
    if (to === 'controle') setReview(readFields());
    track('checkout_step', { step: to, step_number: STEP_ORDER.indexOf(to) + 1 });
    tagSession('checkout_step', to);
    go(to);
  }

  function back() {
    go(STEP_ORDER[Math.max(index - 1, 0)]);
  }

  /** On blur only: a message while someone is still typing is just noise. */
  function checkOne(name: FieldName) {
    const value = readFields()[name] ?? '';
    const message = validateField(name, value, ctx);
    setErrors((e) => {
      const copy = { ...e };
      if (message) copy[name] = message; else delete copy[name];
      return copy;
    });
  }

  const described = (name: FieldName) => (errors[name] ? `err-${name}` : undefined);
  const fieldError = (name: FieldName) =>
    errors[name] ? <span id={`err-${name}`} className={styles.fieldError}>{errors[name]}</span> : null;

  /* ── submit ───────────────────────────────────────────────────────────── */

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    /*
     * Last gate before money. Every step is re-checked, not just this one: a
     * customer can reach the review step and then edit an earlier field
     * through the "Wijzigen" links.
     */
    const values = readFields();
    const bad = firstInvalidStep(values, ctx);
    if (bad) {
      setErrors(validateStep(bad, values, ctx));
      setBlocked(true);
      setStep(bad);
      return;
    }

    setBusy(true);
    setError(null);

    const fd = new FormData(e.currentTarget);
    track('add_shipping_info', { value: totals.totalInc, needs_technician: needsTechnician, items: funnelItems() });
    try {
      const res = await fetch(withBase('/api/checkout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload(fd, lines, honeypot)),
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

  const summaryList = (
    <>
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
      <p className={styles.inclusive}>Alle prijzen zijn inclusief btw. Er komen geen kosten meer bij.</p>
    </>
  );

  return (
    <form ref={formRef} onSubmit={submit} className={styles.grid} noValidate>
      <div className={styles.main}>
        {/*
          * The progress indicator. A list, because that is what it is, and the
          * current step carries aria-current plus "stap 2 van 3" for a screen
          * reader — a row of coloured pills says nothing out loud.
          */}
        <nav aria-label="Voortgang afrekenen">
          <ol className={styles.progress}>
            {STEP_ORDER.map((s, i) => {
              const state = i < index ? 'done' : i === index ? 'now' : 'todo';
              return (
                <li key={s} className={styles[state]} aria-current={i === index ? 'step' : undefined}>
                  <span className={styles.dot} aria-hidden="true">{i < index ? '✓' : i + 1}</span>
                  <span className={styles.stepName}>{STEP_SHORT[s]}</span>
                  <span className="sr-only"> — stap {i + 1} van {STEP_ORDER.length}{i === index ? ' (huidige stap)' : ''}</span>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Announced on arrival; the heading is focused at the same moment. */}
        <p className="sr-only" aria-live="polite">
          Stap {index + 1} van {STEP_ORDER.length}: {STEP_TITLE[step]}
        </p>

        {car && (
          <p className={styles.carNote}>
            <strong>Uw auto:</strong> {describeCar(car)}
            {car.verdict === 'fits'
              ? ' — volgens de leverancier past uw onderdeel hierop.'
              : ' — wij hebben niet automatisch kunnen bevestigen dat het past.'}
          </p>
        )}

        {/* ── step 1: contact ── */}
        <fieldset className={`${styles.card} ${styles.panel}`} hidden={step !== 'contact'} aria-labelledby="kop-contact">
          {/* The heading names the group; an sr-only <legend> too would read it twice. */}
          <h2 id="kop-contact" className={styles.h2} ref={step === 'contact' ? headingRef : undefined} tabIndex={-1}>
            {STEP_TITLE.contact}
          </h2>
          <p className={styles.lede}>
            U hoeft geen account te maken. Wij gebruiken uw e-mailadres voor de
            bestelbevestiging en de track &amp; trace.
          </p>

          <div className={styles.pair}>
            <label>
              <span className={styles.label}>Voornaam *</span>
              <input name="firstname" type="text" required autoComplete="given-name" autoCapitalize="words"
                aria-invalid={!!errors.firstname} aria-describedby={described('firstname')}
                onBlur={() => checkOne('firstname')} className={styles.field} />
              {fieldError('firstname')}
            </label>
            <label>
              <span className={styles.label}>Achternaam *</span>
              <input name="lastname" type="text" required autoComplete="family-name" autoCapitalize="words"
                aria-invalid={!!errors.lastname} aria-describedby={described('lastname')}
                onBlur={() => checkOne('lastname')} className={styles.field} />
              {fieldError('lastname')}
            </label>
          </div>

          <label>
            <span className={styles.label}>E-mailadres *</span>
            <input name="email" type="email" required inputMode="email" autoComplete="email"
              autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="naam@voorbeeld.nl"
              aria-invalid={!!errors.email} aria-describedby={described('email')}
              onBlur={() => checkOne('email')} className={styles.field} />
            {fieldError('email')}
          </label>

          <label>
            <span className={styles.label}>Telefoonnummer{needsTechnician ? '' : ' (niet verplicht)'}</span>
            <input name="phone" type="tel" inputMode="tel" autoComplete="tel"
              className={styles.field} />
            <span className={styles.hint}>
              {needsTechnician
                ? 'Onze monteur belt u om een tijd af te spreken, dus vul dit liever wel in.'
                : 'Alleen als er iets met uw bestelling is.'}
            </span>
          </label>
        </fieldset>

        {/* ── step 2: delivery ── */}
        <fieldset className={`${styles.card} ${styles.panel}`} hidden={step !== 'bezorging'} aria-labelledby="kop-bezorging">
          {/* The heading names the group; an sr-only <legend> too would read it twice. */}
          <h2 id="kop-bezorging" className={styles.h2} ref={step === 'bezorging' ? headingRef : undefined} tabIndex={-1}>
            {STEP_TITLE.bezorging}
          </h2>

          <div className={styles.pair}>
            <label>
              <span className={styles.label}>Postcode *</span>
              <input name="postcode" type="text" required inputMode="text" autoComplete="postal-code"
                autoCapitalize="characters" placeholder="1011 AB"
                value={postcode} onChange={(e) => setPostcode(e.target.value)}
                aria-invalid={!!errors.postcode} aria-describedby={described('postcode')}
                onBlur={() => checkOne('postcode')} className={styles.field} />
              {fieldError('postcode')}
            </label>
            <label>
              <span className={styles.label}>Huisnummer *</span>
              <input name="housenumber" type="text" required inputMode="text" autoComplete="address-line2"
                placeholder="12B"
                aria-invalid={!!errors.housenumber} aria-describedby={described('housenumber')}
                onBlur={() => checkOne('housenumber')} className={styles.field} />
              {fieldError('housenumber')}
            </label>
          </div>
          <label>
            <span className={styles.label}>Straat *</span>
            <input name="street" type="text" required autoComplete="address-line1"
              aria-invalid={!!errors.street} aria-describedby={described('street')}
              onBlur={() => checkOne('street')} className={styles.field} />
            {fieldError('street')}
          </label>
          <label>
            <span className={styles.label}>Plaats *</span>
            <input name="city" type="text" required autoComplete="address-level2"
              aria-invalid={!!errors.city} aria-describedby={described('city')}
              onBlur={() => checkOne('city')} className={styles.field} />
            {fieldError('city')}
          </label>

          <p className={styles.hint}>
            Wij verzenden alleen binnen Nederland. Levertijd 3 tot 5 werkdagen, met track &amp; trace.
            Verzending {formatPrice(totals.shipping)} — {totals.shipping === 0
              ? `gratis, want uw bestelling is boven ${formatPrice(FREE_SHIPPING_FROM)}.`
              : `gratis vanaf ${formatPrice(FREE_SHIPPING_FROM)}.`}
          </p>

          {needsKenteken && (
            <div className={styles.warn}>
              <p>
                {needsTechnician
                  ? 'U heeft gekozen voor een monteurbezoek. Wij hebben uw kenteken nodig om de juiste sleutel voor te bereiden.'
                  : 'Voor frezen en overzetten hebben wij uw kenteken nodig — daarmee bepalen wij het juiste sleutelprofiel.'}
              </p>
              <label>
                <span className={styles.label}>Kenteken *</span>
                <input name="kenteken" type="text" required placeholder="XX-XXX-X"
                  autoCapitalize="characters" autoComplete="off" spellCheck={false}
                  defaultValue={car?.kenteken ?? ''}
                  aria-invalid={!!errors.kenteken} aria-describedby={described('kenteken')}
                  onBlur={() => checkOne('kenteken')} className={`${styles.field} ${styles.plate}`} />
                {fieldError('kenteken')}
              </label>

              {/*
                The key code. Optional, and deliberately placed under the plate
                rather than instead of it: a customer who has only one of the
                two is still served, and both together is better than either.
                The code is what actually determines the cut; the plate is how
                we look it up when they do not have it.
              */}
              <label>
                <span className={styles.label}>Sleutelcode <span className={styles.optional}>(als u die heeft)</span></span>
                <input name="sleutelcode" type="text" placeholder="bijv. K4 2187"
                  autoCapitalize="characters" autoComplete="off" spellCheck={false}
                  className={styles.field} />
                <span className={styles.hint}>
                  Staat op de security card bij uw autopapieren, of op te vragen bij uw dealer.
                  Heeft u hem niet? Laat dit leeg — dan gaan wij uit van uw kenteken.
                </span>
              </label>
              {car?.kenteken && (
                <p className={styles.small}>
                  Dit is het kenteken waarmee u op de productpagina heeft gecontroleerd of het
                  onderdeel past. Klopt er iets niet? Pas het gewoon aan.
                </p>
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
                per e-mail het verzendadres en een korte instructie. Wij zetten de elektronica
                over, frezen de baard en sturen alles binnen twee werkdagen na ontvangst terug —
                verzekerd en met track &amp; trace.
              </p>
            </div>
          )}
        </fieldset>

        {/* ── step 3: review and pay ── */}
        <fieldset className={`${styles.card} ${styles.panel}`} hidden={step !== 'controle'} aria-labelledby="kop-controle">
          {/* The heading names the group; an sr-only <legend> too would read it twice. */}
          <h2 id="kop-controle" className={styles.h2} ref={step === 'controle' ? headingRef : undefined} tabIndex={-1}>
            {STEP_TITLE.controle}
          </h2>

          <dl className={styles.review}>
            <div>
              <dt>Contact</dt>
              <dd>
                {`${review.firstname ?? ''} ${review.lastname ?? ''}`.trim()}<br />
                {review.email}
                {review.phone ? <><br />{review.phone}</> : null}
                <button type="button" className={styles.change} onClick={() => go('contact')}>
                  Wijzigen<span className="sr-only"> — terug naar {STEP_TITLE.contact}</span>
                </button>
              </dd>
            </div>
            <div>
              <dt>Bezorgadres</dt>
              <dd>
                {`${review.street ?? ''} ${review.housenumber ?? ''}`.trim()}<br />
                {review.postcode} {review.city}
                {needsKenteken && review.kenteken ? <><br />Kenteken: <span className={styles.plateText}>{review.kenteken}</span></> : null}
                <button type="button" className={styles.change} onClick={() => go('bezorging')}>
                  Wijzigen<span className="sr-only"> — terug naar {STEP_TITLE.bezorging}</span>
                </button>
              </dd>
            </div>
            {car && (
              <div>
                <dt>Uw auto</dt>
                <dd>{describeCar(car)}</dd>
              </div>
            )}
          </dl>

          {/*
            * The committing step, so everything a Dutch consumer must be told
            * before paying sits here, next to the button. Every figure comes
            * from the same constants the basket charges.
            *
            * TODO: confirm legal copy — the garantie wording below is a
            * summary of /verzending-en-retour and has not been checked by
            * anyone qualified. The delivery window, the shipping price, the
            * free-shipping threshold and the 14-day withdrawal period are the
            * shop's existing published figures and are not invented here.
            */}
          <ul className={styles.trust}>
            <li><strong>Levertijd 3 tot 5 werkdagen</strong>, verzekerd met track &amp; trace.</li>
            <li>
              <strong>Verzending {totals.shipping === 0 ? 'gratis' : formatPrice(totals.shipping)}</strong>
              {totals.shipping === 0 ? `, want uw bestelling is boven ${formatPrice(FREE_SHIPPING_FROM)}.` : `, gratis vanaf ${formatPrice(FREE_SHIPPING_FROM)}.`}
            </li>
            <li><strong>Alle prijzen inclusief btw.</strong> Het bedrag hieronder is wat u betaalt.</li>
            <li>
              <strong>14 dagen herroepingsrecht.</strong>{' '}
              <Link href="/verzending-en-retour#retour">Zo retourneert u</Link>
              {madeToOrder ? ' — behalve voor sleutels die wij voor u frezen of inleren, zie hieronder.' : '.'}
            </li>
            <li>
              Verkoper: {SITE_CONFIG.fullName}, KvK {SITE_CONFIG.kvk}. Vragen? {SITE_CONFIG.phone}.
            </li>
          </ul>

          <p className={styles.terms}>
            Door te bestellen gaat u akkoord met onze{' '}
            <Link href="/algemene-voorwaarden">algemene voorwaarden</Link> en{' '}
            <Link href="/privacybeleid">privacybeleid</Link>. U heeft 14 dagen
            herroepingsrecht (<Link href="/verzending-en-retour#retour">retourneren</Link>) zolang het
            artikel ongebruikt is; een sleutel die is ingeleerd (of waarmee dat is geprobeerd),
            gefreesd, geopend of waarin elektronica is overgezet, levert bij retour niets meer op.
            {madeToOrder &&
              ' Let op: een sleutel die wij voor u frezen of inleren wordt op maat gemaakt; daarvoor geldt geen herroepingsrecht.'}
          </p>
        </fieldset>

        {/* Honeypot — hidden from people, tempting to bots. Outside the steps
            so it is in the DOM from the first render, as it was before. */}
        <input
          type="text" name="company" value={honeypot} tabIndex={-1} autoComplete="off" aria-hidden="true"
          onChange={(e) => setHoneypot(e.target.value)}
          className={styles.honeypot}
        />

        {/* One live region for the whole form: what still needs doing, and why
            the button did not move on. Only filled after a refused advance. */}
        <div aria-live="assertive" className={styles.alerts}>
          {blocked && Object.keys(errors).length > 0 && (
            <div role="alert" className={styles.error}>
              <p>Er ontbreekt nog iets voordat u verder kunt:</p>
              <ul>
                {STEP_FIELDS[step].filter((n) => errors[n]).map((n) => (
                  <li key={n}>{errors[n]}</li>
                ))}
              </ul>
            </div>
          )}
          {error && <p role="alert" className={styles.error}>{error}</p>}
        </div>

        <div className={styles.nav}>
          {index > 0 && (
            <button type="button" onClick={back} className={styles.back}>
              Vorige
            </button>
          )}
          {isLast ? (
            /* BW 6:230v lid 3: the button must say that ordering means paying. */
            <button type="submit" disabled={busy} className={styles.submit}>
              {busy ? 'Bezig…' : `Bestelling plaatsen en ${formatPrice(totals.totalInc)} betalen`}
            </button>
          ) : (
            <button type="button" onClick={next} className={styles.submit}>
              Verder
            </button>
          )}
        </div>

        {isLast && <div className={styles.payments}>{paymentStrip}</div>}
      </div>

      {/*
        * The basket, on every step, so the price is never out of sight while
        * someone is deciding. <details open> rather than a JS toggle: it is
        * open by default, it collapses to one line with the total on a phone,
        * and the keyboard and screen-reader behaviour is the browser's.
        */}
      <aside className={`${styles.card} ${styles.summary}`}>
        <details open className={styles.disclosure}>
          <summary className={styles.disclosureHead}>
            <span className={styles.h2}>Uw bestelling</span>
            <span className={styles.headTotal}>{formatPrice(totals.totalInc)}</span>
          </summary>
          <div className={styles.disclosureBody}>{summaryList}</div>
        </details>
      </aside>
    </form>
  );
}
