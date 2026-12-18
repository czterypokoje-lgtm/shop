'use client';

import { useEffect, useState } from 'react';
import { CUTOFF_HOUR, DELIVERY_TEXT, deliveryPlan, rangeShort, rangeText, timeLeft, type DeliveryPlan } from '@/lib/delivery';

/**
 * The delivery promise as dates, plus the same-day cutoff (src/lib/delivery.ts).
 *
 * Client-side on purpose: a server-rendered date would be cached and could show
 * yesterday's promise. Until it mounts it renders the plain sentence, so there
 * is no layout shift and nothing blank. The countdown refreshes every minute.
 *
 * `compact`: one short line for the product cards.
 * `oldKey`: the customer posts the old key first, so no date can be counted from today.
 */
export default function DeliveryPromise({ inStock, oldKey = false, compact = false }: { inStock: boolean; oldKey?: boolean; compact?: boolean }) {
  const [plan, setPlan] = useState<DeliveryPlan | null>(null);

  useEffect(() => {
    if (!inStock || oldKey) return;
    const tick = () => setPlan(deliveryPlan());
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, [inStock, oldKey]);

  if (!inStock) return <>{compact ? 'Tijdelijk uitverkocht' : 'Uitverkocht'}</>;
  if (oldKey) return <>Op voorraad · wij sturen alles binnen twee werkdagen na ontvangst van uw sleutel terug</>;
  if (!plan) return <>Op voorraad · levertijd {DELIVERY_TEXT}</>;
  if (compact) return <>Op voorraad · bezorgd {rangeShort(plan)}</>;
  return (
    <>
      Op voorraad · bezorgd tussen {rangeText(plan)}
      <br />
      <small>
        {plan.shipsToday
          ? <>Bestel binnen <b>{timeLeft(plan.minutesLeft)}</b>, dan gaat hij vandaag nog op de post</>
          : <>Vóór {CUTOFF_HOUR}:00 besteld = dezelfde dag verzonden · deze bestelling gaat {plan.shipDay} op de post</>}
      </small>
    </>
  );
}
