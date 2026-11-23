'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { withBase } from '@/lib/base';
import { SITE_CONFIG } from '@/config/site.config';
import { checkWithdrawal, withdrawnItems, type WithdrawalField, type WithdrawalStatement, WITHDRAWAL_LIMITS } from '@/lib/withdrawal';
import styles from './page.module.css';

/*
 * Two clicks, as the withdrawal function requires: "Doorgaan" checks the
 * fields and shows what will be sent, "Herroeping bevestigen" sends it. The
 * same check runs again in /api/herroepen. Nothing here refuses a withdrawal
 * on the merits (too late, made to order): that is the office's call
 * afterwards, the statement itself is always accepted.
 */

type Step = 'edit' | 'review' | 'done';
type Errors = Partial<Record<WithdrawalField, string>>;

const EMPTY = { orderNumber: '', email: '', name: '', wholeOrder: true, items: '', reason: '', company: '' };
const FIELD_ORDER: WithdrawalField[] = ['orderNumber', 'email', 'name', 'items'];
const FIELD_ID: Record<WithdrawalField, string> = {
  orderNumber: 'hr-order',
  email: 'hr-email',
  name: 'hr-name',
  items: 'hr-items',
};

export default function WithdrawalForm() {
  const [values, setValues] = useState(EMPTY);
  const [step, setStep] = useState<Step>('edit');
  const [errors, setErrors] = useState<Errors>({});
  const [statement, setStatement] = useState<WithdrawalStatement | null>(null);
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState('');
  const [result, setResult] = useState<{ receivedAtText: string; acknowledged: boolean } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // Each step announces itself: focus moves to its heading so keyboard and screen reader users land on it.
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    headingRef.current?.focus();
  }, [step]);

  const set = (key: keyof typeof EMPTY) => (e: { target: HTMLInputElement | HTMLTextAreaElement }) => {
    const v = e.target instanceof HTMLInputElement && e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setValues((prev) => ({ ...prev, [key]: v }));
  };

  const showErrors = (errs: Errors) => {
    setErrors(errs);
    const first = FIELD_ORDER.find((f) => errs[f]);
    if (first) requestAnimationFrame(() => document.getElementById(FIELD_ID[first])?.focus());
  };

  function onContinue(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const check = checkWithdrawal(values);
    if (!check.ok) { showErrors(check.errors); return; }
    setErrors({});
    setServerError('');
    setStatement(check.value);
    setStep('review');
  }

  async function onConfirm() {
    if (!statement || sending) return;
    setSending(true);
    setServerError('');
    try {
      const res = await fetch(withBase('/api/herroepen'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...statement, company: values.company }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean; error?: string; errors?: Errors; receivedAtText?: string; acknowledged?: boolean;
      };
      if (res.ok && json.ok) {
        setResult({ receivedAtText: json.receivedAtText ?? '', acknowledged: json.acknowledged !== false });
        setStep('done');
        return;
      }
      if (res.status === 400 && json.errors) {
        setStep('edit');
        showErrors(json.errors);
        return;
      }
      setServerError(json.error ?? `Versturen lukte niet. Probeer het opnieuw, of mail uw herroeping naar ${SITE_CONFIG.email}.`);
    } catch {
      setServerError(`Geen verbinding. Probeer het opnieuw, of mail uw herroeping naar ${SITE_CONFIG.email}.`);
    } finally {
      setSending(false);
    }
  }

  const summary = statement && (
    <dl className={styles.summary}>
      <dt>Bestelnummer</dt><dd>{statement.orderNumber}</dd>
      <dt>Naam</dt><dd>{statement.name}</dd>
      <dt>E-mailadres voor de bevestiging</dt><dd>{statement.email}</dd>
      <dt>Wat u herroept</dt><dd>{withdrawnItems(statement)}</dd>
      <dt>Reden</dt><dd>{statement.reason || 'Niet opgegeven'}</dd>
    </dl>
  );

  if (step === 'done' && statement && result) {
    return (
      <section className={styles.box} aria-labelledby="hr-heading">
        <h2 id="hr-heading" ref={headingRef} tabIndex={-1} className={styles.boxTitle}>Herroeping ontvangen</h2>
        <p role="status">
          Wij hebben uw herroeping ontvangen op <strong>{result.receivedAtText}</strong> (Nederlandse tijd).
        </p>
        {result.acknowledged ? (
          <p>
            Een ontvangstbevestiging met deze gegevens is verstuurd naar <strong>{statement.email}</strong>.
            Niets ontvangen? Kijk ook in uw spam-map.
          </p>
        ) : (
          <p className={styles.warn}>
            De bevestigingsmail kon niet automatisch worden verstuurd. Uw herroeping is wel bij ons
            binnen; wij sturen de bevestiging zo snel mogelijk. Bewaar deze pagina, bijvoorbeeld met een
            schermafbeelding.
          </p>
        )}
        {summary}
        <p>
          Stuur het artikel binnen 14 dagen terug en vermeld uw bestelnummer. Vragen? Bel{' '}
          {SITE_CONFIG.phone} of mail <a href={`mailto:${SITE_CONFIG.email}`}>{SITE_CONFIG.email}</a>.
        </p>
      </section>
    );
  }

  if (step === 'review' && statement) {
    return (
      <section className={styles.box} aria-labelledby="hr-heading">
        <p className={styles.stepLabel}>Stap 2 van 2</p>
        <h2 id="hr-heading" ref={headingRef} tabIndex={-1} className={styles.boxTitle}>Controleer en bevestig uw herroeping</h2>
        <p>Klopt alles? Met de knop hieronder herroept u de overeenkomst.</p>
        {summary}
        {serverError && <p className={styles.error} role="alert">{serverError}</p>}
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={onConfirm} disabled={sending} aria-disabled={sending}>
            {sending ? 'Bezig met versturen…' : 'Herroeping bevestigen'}
          </button>
          <button type="button" className={styles.secondary} onClick={() => setStep('edit')} disabled={sending}>
            Gegevens wijzigen
          </button>
        </div>
      </section>
    );
  }

  const describedBy = (f: WithdrawalField, hint?: string) =>
    [hint, errors[f] ? `${FIELD_ID[f]}-error` : null].filter(Boolean).join(' ') || undefined;
  const fieldError = (f: WithdrawalField) =>
    errors[f] ? <span id={`${FIELD_ID[f]}-error`} className={styles.error}>{errors[f]}</span> : null;

  return (
    <form className={styles.box} onSubmit={onContinue} noValidate aria-labelledby="hr-heading">
      <p className={styles.stepLabel}>Stap 1 van 2</p>
      <h2 id="hr-heading" ref={headingRef} tabIndex={-1} className={styles.boxTitle}>Uw gegevens</h2>
      {Object.keys(errors).length > 0 && (
        <p className={styles.error} role="alert">Controleer de gemarkeerde velden.</p>
      )}

      <div className={styles.grid}>
        <div className={styles.field}>
          <label htmlFor="hr-order">Bestelnummer *</label>
          <input
            id="hr-order" name="orderNumber" value={values.orderNumber} onChange={set('orderNumber')}
            maxLength={WITHDRAWAL_LIMITS.orderNumber} autoComplete="off" autoCapitalize="characters" placeholder="AS24-26-K7Q2XM"
            required aria-invalid={Boolean(errors.orderNumber)} aria-describedby={describedBy('orderNumber', 'hr-order-hint')}
          />
          <small id="hr-order-hint" className={styles.hint}>Staat in uw bevestigingsmail. Kwijt? Vul dan de besteldatum in.</small>
          {fieldError('orderNumber')}
        </div>
        <div className={styles.field}>
          <label htmlFor="hr-email">E-mailadres *</label>
          <input
            id="hr-email" name="email" type="email" value={values.email} onChange={set('email')}
            maxLength={WITHDRAWAL_LIMITS.email} autoComplete="email" inputMode="email"
            required aria-invalid={Boolean(errors.email)} aria-describedby={describedBy('email', 'hr-email-hint')}
          />
          <small id="hr-email-hint" className={styles.hint}>Bij voorkeur het adres waarmee u bestelde. Hierheen sturen wij de bevestiging.</small>
          {fieldError('email')}
        </div>
        <div className={`${styles.field} ${styles.wide}`}>
          <label htmlFor="hr-name">Naam *</label>
          <input
            id="hr-name" name="name" value={values.name} onChange={set('name')}
            maxLength={WITHDRAWAL_LIMITS.name} autoComplete="name"
            required aria-invalid={Boolean(errors.name)} aria-describedby={describedBy('name')}
          />
          {fieldError('name')}
        </div>
      </div>

      <fieldset className={styles.fieldset}>
        <legend>Wat wilt u herroepen? *</legend>
        <label htmlFor="hr-whole" className={styles.check}>
          <input id="hr-whole" name="wholeOrder" type="checkbox" checked={values.wholeOrder} onChange={set('wholeOrder')} />
          De hele bestelling
        </label>
        <div className={styles.field}>
          <label htmlFor="hr-items">{values.wholeOrder ? 'Toelichting (optioneel)' : 'Welke artikelen? *'}</label>
          <textarea
            id="hr-items" name="items" rows={3} value={values.items} onChange={set('items')}
            maxLength={WITHDRAWAL_LIMITS.items} placeholder="Bijv. 1× sleutelbehuizing VW 3 knoppen"
            required={!values.wholeOrder} aria-invalid={Boolean(errors.items)} aria-describedby={describedBy('items')}
          />
          {fieldError('items')}
        </div>
      </fieldset>

      <div className={styles.field}>
        <label htmlFor="hr-reason">Reden (optioneel)</label>
        <textarea
          id="hr-reason" name="reason" rows={3} value={values.reason} onChange={set('reason')}
          maxLength={WITHDRAWAL_LIMITS.reason} aria-describedby="hr-reason-hint"
        />
        <small id="hr-reason-hint" className={styles.hint}>U hoeft geen reden op te geven.</small>
      </div>

      <input
        name="company" value={values.company} onChange={set('company')}
        tabIndex={-1} autoComplete="off" className={styles.hp} aria-hidden="true"
      />

      <div className={styles.actions}>
        <button type="submit" className={styles.primary}>Doorgaan</button>
      </div>
      <p className={styles.hint}>U ziet eerst een overzicht; pas na &ldquo;Herroeping bevestigen&rdquo; wordt uw herroeping verstuurd.</p>
    </form>
  );
}
