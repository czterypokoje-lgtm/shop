'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { fitmentVerdict, type Verdict } from '@/lib/fitment';
import type { Fitment } from '@/lib/catalog';
import { WHATSAPP_URL } from '@/config/site.config';
import { track } from '@/lib/track';
import { findByPlate } from '@/lib/plate';
import { carName, carUrl, rememberCar, useCar } from '@/lib/yourCar';
import type { Why } from '@/lib/otherOptions';
import s from './YourCar.module.css';

/** Product page, above the photo: does this fit my car? Asks for the plate once, then answers on every product. */
export default function YourCar({ fitment, part }: { fitment: Fitment[]; part: { chip: string | null; blade: string | null; frequency: string | null } }) {
  const car = useCar();
  const [plate, setPlate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!fitment.length) return null;

  const check = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const r = await findByPlate(plate).catch(() => null);
    setBusy(false);
    track('kenteken_search', { found: Boolean(r?.ok), make: r?.car?.make, model: r?.car?.model, year: r?.car?.year, results: r?.count ?? 0 });
    if (!r?.ok) setError(r?.error ?? 'De kentekencheck werkt even niet.');
  };

  if (!car) {
    return (
      <form className={s.ask} onSubmit={check}>
        <label htmlFor="past-kenteken">Past dit op uw auto?</label>
        <div className={s.row}>
          <span className={s.nl} aria-hidden="true">NL</span>
          <input id="past-kenteken" value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} placeholder="Uw kenteken" autoComplete="off" spellCheck={false} maxLength={10} required />
          <button type="submit" disabled={busy}>{busy ? 'Zoeken…' : 'Controleer'}</button>
        </div>
        <p role="status">{error && <>{error} </>}<a href="#past-dit">Geen Nederlands kenteken? Kies merk en model</a></p>
      </form>
    );
  }

  const verdict = fitmentVerdict({ make: car.make, model: car.model, year: Number(car.year) || 0 }, fitment, part);
  const listed = fitment.some((f) => f.make === car.make);
  const other = <button type="button" className={s.other} onClick={() => rememberCar(null)}>Andere auto?</button>;
  const photo = <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">app ons een foto</a>;
  if (verdict === 'fits') return <p role="status" className={`${s.msg} ${s.fits}`}>✓ Volgens de leverancier past dit op uw <strong>{carName(car)}</strong>. {other}</p>;
  if (verdict === 'unknown' && listed) return <p role="status" className={`${s.msg} ${s.maybe}`}>De <strong>{car.make} {car.model}</strong> staat bij dit artikel, maar uw bouwjaar is niet bevestigd. Vergelijk de foto met uw sleutel of {photo}: wij controleren het gratis. {other}</p>;
  return (
    <p role="status" className={`${s.msg} ${s.no}`}>
      Let op: uw <strong>{carName(car)}</strong> staat niet bij dit artikel.{' '}
      {car.known ? <Link href={carUrl(car)}>Bekijk wat wel bij uw auto hoort</Link> : <>Niet zeker? {photo}.</>} {other}
    </p>
  );
}

const SHOWS = /^\/($|categorie|merk|product|zoeken)/;

/** Under the header: the visitor's own car, with the way back to its parts. */
export function YourCarBar() {
  const car = useCar();
  if (!SHOWS.test(usePathname()) || !car?.known) return null;
  return (
    <div className={s.bar}>
      <span>Uw auto: <strong>{carName(car)}</strong></span>
      <Link href={carUrl(car)}>Toon artikelen</Link>
      <button type="button" onClick={() => rememberCar(null)} aria-label="Deze auto vergeten">×</button>
    </div>
  );
}

/** On a card in the list for one car. */
/** Why an article stands under "Andere opties": a reason to look, never a promise that it fits. */
export function OptionBadge({ why, make, model }: { why: Why; make: string; model: string }) {
  return why === 'years'
    ? <span className={`${s.badge} ${s.no}`}>{model} · ander bouwjaar</span>
    : <span className={`${s.badge} ${s.maybe}`}>{why === 'make' ? `Voor ${make} · model niet bevestigd` : `Sleutelbaard ${why.blade} · komt voor bij de ${model}`}</span>;
}

export function FitBadge({ verdict, model, year }: { verdict: Verdict; model: string; year: number }) {
  return verdict === 'fits'
    ? <span className={`${s.badge} ${s.fits}`}>✓ Past op {model}{year ? ` (${year})` : ''}</span>
    : verdict === 'unknown'
      ? <span className={`${s.badge} ${s.maybe}`}>Voor {model} · vergelijk met uw sleutel</span>
      : <span className={`${s.badge} ${s.no}`}>Voor andere bouwjaren</span>;
}
