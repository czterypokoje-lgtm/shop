'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { addToCart } from '@/lib/cart';
import { formatPrice } from '@/lib/money';
import { SERVICE_SURCHARGE } from '@/lib/services';
import s from './page.module.css';

export interface Housing { slug: string; href: string; name: string; image: string; buttons: number; price: number }

const href = (slug: string) => `/reparatie?merk=${slug}#behuizing`;

/** Shown as buttons; every other make is in the list next to them. */
const POPULAR = ['volkswagen', 'opel', 'peugeot', 'renault', 'ford', 'bmw', 'audi', 'citroen'];

export default function RepairFunnel({ makes, make, makeName, items, whatsapp }: {
  makes: { name: string; slug: string }[];
  make: string;
  makeName: string;
  items: Housing[];
  whatsapp: string;
}) {
  const router = useRouter();
  const seen = useRef(make);
  // A make chosen on this page goes on to its housings; an ad link (?merk=) starts at the top.
  // Instant: the page's smooth scrolling is cut off by the navigation itself.
  useEffect(() => {
    if (seen.current === make) return;
    seen.current = make;
    document.getElementById('stap-2')?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [make]);

  return (
    <>
      <h2><span className={s.num}>1</span> Wat is het merk van uw auto?</h2>
      <div className={s.makes}>
        {makes.filter((m) => POPULAR.includes(m.slug)).map((m) => (
          <Link key={m.slug} href={href(m.slug)} scroll={false} className={m.slug === make ? s.on : undefined} aria-current={m.slug === make ? 'true' : undefined}>{m.name}</Link>
        ))}
        <select aria-label="Alle merken" value={make} onChange={(e) => e.target.value && router.push(href(e.target.value), { scroll: false })}>
          <option value="">Alle merken…</option>
          {makes.map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}
        </select>
      </div>
      {make && <Choose key={make} items={items} whatsapp={`${whatsapp}?text=${encodeURIComponent(`Hallo, ik wil mijn ${makeName}-sleutel laten repareren. Welke behuizing heb ik nodig? Ik stuur een foto mee.`)}`} />}
    </>
  );
}

/** Housing, cutting, total. Mounted per make, so another make starts empty. */
function Choose({ items, whatsapp }: { items: Housing[]; whatsapp: string }) {
  const router = useRouter();
  const [buttons, setButtons] = useState(0);
  const [picked, setPicked] = useState<Housing | null>(null);
  // Starts at "no": a paid extra may not be chosen for the customer (BW 6:230j).
  const [cut, setCut] = useState(false);

  const step2 = useRef<HTMLHeadingElement>(null);
  const toStep2 = () => step2.current?.scrollIntoView({ block: 'start', behavior: 'instant' });

  const pick = (h: Housing | null) => { setPicked(h); window.requestAnimationFrame(toStep2); };

  const counts = [...new Set(items.map((i) => i.buttons))].sort((a, b) => a - b);
  // Once chosen only that one stays, so the question about cutting cannot be scrolled past.
  const shown = picked ? [picked] : buttons ? items.filter((i) => i.buttons === buttons) : items;
  const service = cut ? 'repair_and_cut' : 'repair';
  const total = picked ? picked.price + SERVICE_SURCHARGE[service] : 0;

  const order = () => {
    if (!picked) return;
    addToCart(picked.slug, service, { name: picked.name, price: picked.price });
    router.push('/winkelmand');
  };

  return (
    <>
      <h2 id="stap-2" ref={step2} className={s.step2}><span className={s.num}>2</span> Welke behuizing lijkt op uw sleutel?</h2>
      {!picked && counts.length > 1 && (
        <div className={s.makes} role="group" aria-label="Aantal knoppen">
          {[0, ...counts].map((n) => (
            <button key={n} type="button" className={n === buttons ? s.on : undefined} aria-pressed={n === buttons} onClick={() => setButtons(n)}>
              {n ? `${n} ${n === 1 ? 'knop' : 'knoppen'}` : 'Alle'}
            </button>
          ))}
        </div>
      )}
      {!picked && <p className={s.note}>Let op de vorm, het aantal knoppen en de baard. De prijs is inclusief reparatie.</p>}
      <div className={`${s.grid} ${picked ? s.one : ''}`}>
        {shown.map((i) => (
          <div key={i.slug} className={`${s.card} ${picked?.slug === i.slug ? s.picked : ''}`}>
            <button type="button" aria-pressed={picked?.slug === i.slug} onClick={() => pick(picked ? null : i)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={i.image} alt="" width={160} height={160} loading="lazy" />
              <span className={s.name}>{i.name}</span>
              <b>{formatPrice(i.price + SERVICE_SURCHARGE.repair)}</b>
              <small>behuizing + reparatie</small>
              <span className={s.pick}>{picked ? 'Andere kiezen' : 'Kies deze'}</span>
            </button>
            <Link href={i.href} aria-label={`Details van ${i.name}`}>Details</Link>
          </div>
        ))}
      </div>
      {!picked && (
        <p className={s.help}>
          <span><b>Niet zeker of staat hij er niet bij?</b> Stuur een foto van uw sleutel. Wij zeggen welke behuizing past.</span>
          <a className={s.wa} href={whatsapp} target="_blank" rel="noopener noreferrer">App een foto</a>
        </p>
      )}

      {picked && (
        <>
          <h2><span className={s.num}>3</span> Moeten wij ook de sleutelbaard frezen?</h2>
          <div className={s.choice} role="radiogroup" aria-label="Sleutelbaard frezen">
            <label className={cut ? undefined : s.picked}><input type="radio" name="frezen" checked={!cut} onChange={() => setCut(false)} /><b>Nee, niet frezen</b><span>Geen extra kosten</span></label>
            <label className={cut ? s.picked : undefined}><input type="radio" name="frezen" checked={cut} onChange={() => setCut(true)} /><b>Ja, op sleutelcode</b><span>+ {formatPrice(SERVICE_SURCHARGE.cut_only)}</span></label>
          </div>
          {cut && <p className={s.note}>Bij het afrekenen vragen wij uw sleutelcode: van uw security card of de dealer.</p>}

          <dl className={s.sum}>
            <div><dt>Behuizing, {picked.buttons} {picked.buttons === 1 ? 'knop' : 'knoppen'}</dt><dd>{formatPrice(picked.price)}</dd></div>
            <div><dt>Reparatie + elektronica overzetten</dt><dd>{formatPrice(SERVICE_SURCHARGE.repair)}</dd></div>
            {cut && <div><dt>Baard frezen op sleutelcode</dt><dd>{formatPrice(SERVICE_SURCHARGE.cut_only)}</dd></div>}
          </dl>
          <div className={s.bar} data-chat-above="">
            <span><small>Totaal incl. btw</small><b aria-live="polite">{formatPrice(total)}</b></span>
            <button type="button" onClick={order}>{cut ? 'Behuizing, reparatie en frezen bestellen' : 'Behuizing en reparatie bestellen'}</button>
          </div>
        </>
      )}
    </>
  );
}
