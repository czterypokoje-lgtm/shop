'use client';

import { useEffect, useState } from 'react';
import { CUTOFF_HOUR, DELIVERY_TEXT, deliveryPlan, rangeShort, rangeText, timeLeft, type DeliveryPlan } from '@/lib/delivery';
import type { ShipWait } from '@/lib/services';

/**
 * The delivery promise as dates, plus the same-day cutoff (src/lib/delivery.ts).
 *
 * Client-side on purpose: a server-rendered date would be cached and could show
 * yesterday's promise. Until it mounts it renders the plain sentence, so there
 * is no layout shift and nothing blank. The countdown refreshes every minute.
 *
 * `compact`: one short line for the product cards.
 * `wait`: a service has to be carried out first, so no date can be counted from today.
 * `services`: on a product page, where nothing is chosen yet: the article can be ordered with a service.
 */
export default function DeliveryPromise({ inStock, wait = null, services = false, compact = false }: { inStock: boolean; wait?: ShipWait; services?: boolean; compact?: boolean }) {
  const [plan, setPlan] = useState<DeliveryPlan | null>(null);

  useEffect(() => {
    if (!inStock || wait) return;
    const tick = () => setPlan(deliveryPlan());
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, [inStock, wait]);

  if (!inStock) return <>{compact ? 'Tijdelijk uitverkocht' : 'Uitverkocht'}</>;
  if (wait === 'technician') return <>Op voorraad · wij bellen u om een afspraak te maken</>;
  if (wait === 'old_key') return <>Op voorraad · wij sturen alles binnen twee werkdagen na ontvangst van uw sleutel terug</>;
  if (wait) return <>Op voorraad · verzending na uitvoering van de service</>;
  if (!plan) return <>Op voorraad · levertijd {DELIVERY_TEXT}</>;
  if (compact) return <>Op voorraad · naar verwachting bezorgd {rangeShort(plan)}</>;
  return (
    <>
      Op voorraad · naar verwachting bezorgd tussen {rangeText(plan)}
      <br />
      <small>
        {plan.shipsToday
          ? <>Bestel binnen <b>{timeLeft(plan.minutesLeft)}</b>, dan gaat hij meestal vandaag nog op de post</>
          : <>Vóór {CUTOFF_HOUR}:00 besteld = meestal dezelfde werkdag verzonden · deze bestelling gaat naar verwachting {plan.shipDay} op de post</>}
        {services && <><br />Kiest u een service, dan verzenden wij na uitvoering daarvan</>}
      </small>
    </>
  );
}
