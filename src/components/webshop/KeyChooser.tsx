'use client';
import React, { useId } from 'react';
import { formatPrice } from '@/lib/money';
import type { Extra } from '@/lib/cart';
import { REPAIR_VS_TRANSFER, SERVICE_DESCRIPTION, serviceTotal, type ServiceOption } from '@/lib/services';
import styles from './KeyChooser.module.css';

/**
 * The choices that turn a part into a working key, one question at a time.
 *
 * Each question is a pair of cards: the free answer first and chosen, the paid
 * one beside it. Nothing that costs money is ever chosen in advance (BW
 * 6:230j). Choosing the technician removes the questions he answers himself.
 */
export interface Choice { second: boolean; tech: boolean; cut: boolean; send: boolean; repair: boolean; /** 0 none, 1 one cell, 2 the pack of ten. */ battery: 0 | 1 | 2; pouch: boolean }
export const NO_CHOICE: Choice = { second: false, tech: false, cut: false, send: false, repair: false, battery: 0, pouch: false };

export const serviceOf = (c: Choice): ServiceOption =>
  c.tech ? 'mobile_tech' : c.repair ? (c.cut ? 'repair_and_cut' : 'repair') : c.cut && c.send ? 'cut_and_send' : c.cut ? 'cut_only' : c.send ? 'send_in' : 'product_only';


const ICON = { width: 40, height: 40, viewBox: '0 0 48 48', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
const icons = {
  one: <svg {...ICON}><circle cx="24" cy="14" r="8" /><circle cx="24" cy="12" r="2" /><path d="M21 21.500V42h6V38h3v-4h-3V21.500" /></svg>,
  two: <svg {...ICON}><circle cx="14" cy="14" r="8" /><circle cx="14" cy="12" r="2" /><path d="M11 21.500V42h6V38h3v-4h-3V21.500" /><circle cx="34" cy="14" r="8" /><circle cx="34" cy="12" r="2" /><path d="M31 21.500V42h6V38h3v-4h-3V21.500" /></svg>,
  self: <svg {...ICON}><path d="M9 22 24 10l15 12v17H9z" /><circle cx="24" cy="28" r="4" /><path d="M24 32v5" /></svg>,
  tech: <svg {...ICON}><path d="M4 32V16h23v16M27 21h9l8 7v4h-4M4 32h4M16 32h14" /><circle cx="12" cy="33" r="4" /><circle cx="35" cy="33" r="4" /></svg>,
  blank: <svg {...ICON}><circle cx="13" cy="24" r="8" /><circle cx="11" cy="24" r="2" /><path d="M21 21h22l2 3-2 3H21" /></svg>,
  cut: <svg {...ICON}><circle cx="13" cy="24" r="8" /><circle cx="11" cy="24" r="2" /><path d="M21 21h22l2 3-3 3-3-2-3 3-3-3-3 3-3-3-2 2h-2" /></svg>,
  keep: <svg {...ICON}><rect x="15" y="6" width="18" height="36" rx="8" /><circle cx="24" cy="16" r="3" /><circle cx="24" cy="26" r="3" /></svg>,
  repair: <svg {...ICON}><path d="M30 8a9 9 0 0 0-8 13L8 35a3.5 3.5 0 0 0 5 5l14-14a9 9 0 0 0 12-11l-6 5-5-5z" /></svg>,
  move: <svg {...ICON}><rect x="5" y="10" width="13" height="28" rx="6" /><rect x="30" y="10" width="13" height="28" rx="6" /><path d="M20 24h8M25 20.5l3.5 3.5-3.5 3.5" /></svg>,
  none: <svg {...ICON}><circle cx="24" cy="24" r="14" /><path d="m14 34 20-20" /></svg>,
};

function Step({ title, question, options, value, onChange, info }: {
  title: string;
  question: string;
  options: [{ label: string; icon: React.ReactNode }, ...{ label: string; icon: React.ReactNode; fee: number; saved?: number }[]];
  /** The chosen card; true is the second one. */
  value: boolean | number;
  onChange: (paid: boolean, card: number) => void;
  info?: string | null;
}) {
  const name = useId();
  return (
    <fieldset className={styles.step}>
      <legend className={styles.legend}><b>{title}.</b> {question}</legend>
      <div className={styles.cards}>
        {options.map((o, i) => {
          const on = Number(value) === i;
          return (
            <label key={o.label} className={`${styles.card} ${on ? styles.on : ''}`}>
              <input type="radio" name={name} checked={on} onChange={() => onChange(i > 0, i)} />
              <span className={styles.icon}>{o.icon}</span>
              <span className={styles.label}>{o.label}</span>
              <span className={styles.fee}>{'fee' in o ? `+ ${formatPrice(o.fee)}` : 'Geen extra kosten'}</span>
              {'saved' in o && !!o.saved && <span className={styles.saved}>Bespaar {formatPrice(o.saved)}</span>}
            </label>
          );
        })}
      </div>
      {info && <p className={styles.info}>{info}</p>}
    </fieldset>
  );
}

export default function KeyChooser({ services, battery, loose, pouch, secondPrice, secondSaved, noun, choice, onChange, techNote }: {
  services: ServiceOption[];
  battery: Extra | null;
  loose: Extra | null;
  pouch: Extra | null;
  /** What a second key costs after the discount; null when it is not offered. */
  secondPrice: number | null;
  secondSaved: number;
  noun: { one: string; many: string };
  choice: Choice;
  onChange: (c: Choice) => void;
  techNote: string;
}) {
  const set = (patch: Partial<Choice>) => onChange({ ...choice, ...patch });
  const has = (s: ServiceOption) => services.includes(s);
  // Cutting and transfer are per key, so the card shows what both keys cost.
  const fee = (s: ServiceOption) => serviceTotal(s, choice.second ? 2 : 1);

  return (
    <div className={styles.steps}>
      {secondPrice != null && (
        <Step
          title={noun.one === 'sleutel' ? 'Reservesleutel' : 'Aantal'}
          question="Meteen een tweede erbij?"
          options={[{ label: `1 ${noun.one}`, icon: icons.one }, { label: `2 ${noun.many}`, icon: icons.two, fee: secondPrice, saved: secondSaved }]}
          value={choice.second}
          onChange={(v) => set({ second: v })}
        />
      )}
      {has('mobile_tech') && (
        <Step
          title="Inleren"
          question="Wie leert de sleutel in op uw auto?"
          options={[{ label: 'Dat regel ik zelf', icon: icons.self }, { label: 'Monteur aan huis', icon: icons.tech, fee: fee('mobile_tech') }]}
          value={choice.tech}
          onChange={(tech) => set(tech ? { tech, cut: false, send: false, repair: false } : { tech })}
          info={choice.tech ? `${SERVICE_DESCRIPTION.mobile_tech} ${techNote}` : null}
        />
      )}
      {has('cut_only') && !choice.tech && (
        <Step
          title="Sleutelbaard"
          question="Moeten wij hem voor u frezen?"
          options={[{ label: 'Ongefreesd', icon: icons.blank }, { label: 'Frezen op sleutelcode', icon: icons.cut, fee: fee('cut_only') }]}
          value={choice.cut}
          onChange={(cut) => set({ cut })}
          info={choice.cut ? SERVICE_DESCRIPTION.cut_only : null}
        />
      )}
      {has('send_in') && !choice.tech && (
        <Step
          title="Elektronica"
          question={has('repair') ? 'Overzetten uit uw oude sleutel, of ook repareren?' : 'Overzetten uit uw oude sleutel?'}
          options={[
            { label: 'Niet nodig', icon: icons.keep },
            { label: 'Laten overzetten', icon: icons.move, fee: fee('send_in') },
            ...(has('repair') ? [{ label: 'Repareren en overzetten', icon: icons.repair, fee: fee('repair') }] : []),
          ]}
          value={choice.repair ? 2 : choice.send}
          onChange={(_, card) => set({ send: card === 1, repair: card === 2 })}
          info={has('repair') ? REPAIR_VS_TRANSFER : choice.send ? SERVICE_DESCRIPTION.send_in : null}
        />
      )}
      {battery && (
        <Step
          title="Batterij"
          question="De juiste batterij erbij?"
          options={[
            { label: 'Zonder batterij', icon: icons.none },
            // eslint-disable-next-line @next/next/no-img-element
            ...(loose ? [{ label: '1 batterij', icon: <img src={loose.image} alt="" width={40} height={40} />, fee: loose.price }] : []),
            // eslint-disable-next-line @next/next/no-img-element
            { label: '10 batterijen', icon: <img src={battery.image} alt="" width={40} height={40} />, fee: battery.price },
          ]}
          value={loose ? choice.battery : choice.battery === 2}
          onChange={(_, card) => set({ battery: card === 0 ? 0 : card === 1 && loose ? 1 : 2 })}
          info={choice.battery === 1 ? loose?.title : choice.battery ? battery.title : null}
        />
      )}
      {pouch && (
        <Step
          title="Beschermhoes"
          question="Uw keyless sleutel beschermen tegen diefstal?"
          options={[
            { label: 'Zonder hoes', icon: icons.none },
            // eslint-disable-next-line @next/next/no-img-element
            { label: 'Met beschermhoes', icon: <img src={pouch.image} alt="" width={40} height={40} />, fee: pouch.price },
          ]}
          value={choice.pouch}
          onChange={(p) => set({ pouch: p })}
          info={choice.pouch ? 'Schermt het signaal van uw sleutel af, zodat dieven het thuis niet kunnen doorgeven aan uw auto.' : null}
        />
      )}
    </div>
  );
}
