'use client';
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getConsentServerSnapshot, getConsentSnapshot, subscribeConsent } from '@/lib/consent';
import { findByPlate } from '@/lib/plate';
import { track } from '@/lib/track';
import { useCar } from '@/lib/yourCar';
import s from './YourCar.module.css';

const SEEN = 'as24:kentekenvraag';
/** Pages where a visitor is choosing. Home and the product page have a plate box of their own; the checkout is left alone. */
const ON = /^\/(catalogus|categorie|merk|zoeken|advies|aanbiedingen)(\/|$)/;
const DELAY = 8000;

/**
 * The one pop-up of the shop: the plate, because that is what visitors use.
 * Once per tab, never over the cookie question, never for a car we already know,
 * and not on a phone (CSS): there it would cover the prices, and the header asks.
 */
export default function PlatePrompt() {
  const path = usePathname();
  const router = useRouter();
  const car = useCar();
  const consent = useSyncExternalStore(subscribeConsent, getConsentSnapshot, getConsentServerSnapshot);
  const [open, setOpen] = useState(false);
  const [plate, setPlate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const wanted = Boolean(consent) && !car && ON.test(path);

  useEffect(() => {
    if (!wanted) return;
    const timer = setTimeout(() => {
      try {
        if (sessionStorage.getItem(SEEN)) return;
        sessionStorage.setItem(SEEN, '1');
      } catch { return; } // private mode: it would come back on every page
      if (!window.matchMedia('(min-width: 761px)').matches) return;
      setOpen(true);
      track('plate_popup', { action: 'shown' });
    }, DELAY);
    return () => clearTimeout(timer);
  }, [wanted]);

  if (!open || !wanted) return null;

  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const r = await findByPlate(plate).catch(() => null);
    setBusy(false);
    track('kenteken_search', { placement: 'popup', found: Boolean(r?.url), make: r?.car?.make, model: r?.car?.model, year: r?.car?.year, results: r?.count ?? 0 });
    if (r?.url) { setOpen(false); router.push(r.url); return; }
    setError(r?.error ?? (r?.ok ? 'Voor deze auto hebben wij online niets. App ons, dan zoeken wij mee.' : 'De kentekencheck werkt even niet.'));
  };

  return (
    <aside className={s.prompt} aria-label="Zoek op kenteken">
      <button type="button" className={s.promptClose} aria-label="Sluiten" onClick={() => { setOpen(false); track('plate_popup', { action: 'closed' }); }}>×</button>
      <form className={s.ask} onSubmit={find}>
        <label htmlFor="vraag-kenteken">Welke sleutel past op uw auto?</label>
        <div className={s.row}>
          <span className={s.nl} aria-hidden="true">NL</span>
          <input id="vraag-kenteken" value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} placeholder="Uw kenteken" autoComplete="off" spellCheck={false} maxLength={10} required />
          <button type="submit" disabled={busy}>{busy ? 'Zoeken…' : 'Toon sleutels'}</button>
        </div>
        <p role="status">{error || 'U ziet direct wat er voor uw auto is.'}</p>
      </form>
    </aside>
  );
}
