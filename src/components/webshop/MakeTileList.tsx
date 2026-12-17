'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import s from './MakeTiles.module.css';

/** The makes a phone shows first; the rest appears on typing or behind "Alle merken". */
const POPULAR = ['volkswagen', 'opel', 'peugeot', 'renault', 'ford', 'bmw', 'audi', 'citroen', 'toyota'];
const norm = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^vw/, 'volkswagen');

export default function MakeTileList({ makes }: { makes: { make: string; slug: string; photo: string | null; count: number; href: string }[] }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const needle = norm(q);
  const shown = makes.filter((m) => norm(m.make).includes(needle));
  const more = !all && !needle && makes.some((m) => !POPULAR.includes(m.slug));
  return (
    <section className={s.box} aria-label="Kies uw automerk">
      <form className={s.head} onSubmit={(e) => { e.preventDefault(); if (needle && shown.length === 1) router.push(shown[0].href); }}>
        <h2>Kies uw automerk</h2>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Typ uw merk, bijv. Kia" aria-label="Zoek uw automerk" autoComplete="off" />
      </form>
      <ul>
        {shown.map((m) => (
          <li key={m.slug} className={more && !POPULAR.includes(m.slug) ? s.more : undefined}>
            <Link href={m.href}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {m.photo && <img src={m.photo} alt="" width={52} height={52} loading="lazy" />}
              <b>{m.make}</b> <span>{m.count}</span>
            </Link>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className={s.none} role="status">Geen merk gevonden met deze naam. Zoek hierboven op artikelcode, of bel ons.</p>}
      {more && <button type="button" className={s.toggle} onClick={() => setAll(true)}>Alle {makes.length} merken</button>}
    </section>
  );
}
