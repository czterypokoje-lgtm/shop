'use client';

import { useEffect, useState } from 'react';

const DAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

/** Add n working days, skipping weekends. Dutch public holidays are not modelled. */
function addWorkingDays(from: Date, n: number) {
  const d = new Date(from);
  let left = n;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) left--;
  }
  return d;
}

const fmt = (d: Date) => `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;

/**
 * The delivery promise, as a date.
 *
 * The shop already promised "levertijd 3-5 werkdagen" — this says the same
 * thing as two dates the customer can plan around. It invents no new
 * commitment: the range is exactly the one already stated, counted from today
 * because the order has not shipped yet.
 *
 * Why it earns a component: vague or slow delivery is the second-largest
 * documented reason carts are abandoned, and roughly half of e-commerce sites
 * show no date at all. "Woensdag 12 november" is something a customer can plan
 * around; "3 tot 5 werkdagen" is arithmetic they have to do themselves while
 * standing next to a car that will not start.
 *
 * Client-side on purpose: a server-rendered date would be cached and could show
 * yesterday's promise. Until it mounts it renders the original sentence, so
 * there is no layout shift and nothing blank.
 */
/** `oldKey`: the customer posts the old key first, so no date can be counted from today. */
export default function DeliveryPromise({ inStock, oldKey = false }: { inStock: boolean; oldKey?: boolean }) {
  const [range, setRange] = useState<string | null>(null);

  useEffect(() => {
    if (!inStock) return;
    const now = new Date();
    const from = addWorkingDays(now, 3);
    const to = addWorkingDays(now, 5);
    setRange(
      from.getMonth() === to.getMonth()
        ? `${DAYS[from.getDay()]} ${from.getDate()} en ${fmt(to)}`
        : `${fmt(from)} en ${fmt(to)}`
    );
  }, [inStock]);

  if (!inStock) return <>Uitverkocht</>;
  if (oldKey) return <>Op voorraad · wij sturen alles binnen twee werkdagen na ontvangst van uw sleutel terug</>;
  if (!range) return <>Op voorraad · levertijd 3–5 werkdagen</>;
  return <>Op voorraad · bezorgd tussen {range}</>;
}
