'use client';
import { useState } from 'react';
import { formatPrice } from '@/lib/money';
import { SERVICE_SURCHARGE } from '@/lib/services';
import AddToCartButton from '@/components/webshop/AddToCartButton';
import s from './page.module.css';

export default function RepairOrder({ slug, name, price }: { slug: string; name: string; price: number }) {
  // Starts unticked: a paid extra may not be chosen for the customer (BW 6:230j).
  const [cut, setCut] = useState(false);
  const service = cut ? 'repair_and_cut' : 'repair';
  return (
    <>
      <div className={s.sum}>
        <dl>
          <div><dt>Behuizing</dt><dd>{formatPrice(price)}</dd></div>
          <div><dt>Reparatie + overzetten</dt><dd>{formatPrice(SERVICE_SURCHARGE.repair)}</dd></div>
        </dl>
        <label className={s.cut}>
          <input type="checkbox" checked={cut} onChange={(e) => setCut(e.target.checked)} />
          <span>
            Baard laten frezen op sleutelcode (+ {formatPrice(SERVICE_SURCHARGE.cut_only)})
            <small>Daarvoor vragen wij bij het afrekenen uw sleutelcode: van uw security card of de dealer.</small>
          </span>
        </label>
        <dl>
          <div className={s.total}><dt>Samen, incl. btw</dt><dd aria-live="polite">{formatPrice(price + SERVICE_SURCHARGE[service])}</dd></div>
        </dl>
      </div>
      <AddToCartButton slug={slug} name={name} price={price} service={service} label={cut ? 'Behuizing, reparatie en frezen bestellen' : 'Behuizing en reparatie bestellen'} />
    </>
  );
}
