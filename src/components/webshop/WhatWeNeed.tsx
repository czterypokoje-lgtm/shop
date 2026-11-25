'use client';

import { useState } from 'react';
import { SERVICE_NEEDS, SERVICE_LABEL, type ServiceOption } from '@/lib/services';
import styles from './WhatWeNeed.module.css';

/**
 * What the customer has to give us before a service can be carried out.
 *
 * SERVICE_NEEDS has always known this — {kenteken, oldKey} per service — but
 * nothing ever showed it to the customer. They picked "Frezen op sleutelcode"
 * (EUR 19,95), read one line telling them to "geef uw sleutelcode door", and
 * were given no field to put it in and no idea where to find it. The code then
 * arrives wrong, or not at all, and the blade is cut to it anyway.
 *
 * Shown before the buy button rather than at checkout. By checkout the customer
 * has already decided; a surprise request there is friction at the worst
 * possible moment, and a code typed under pressure is a code typed wrong.
 *
 * The warning is the point of this component, not decoration. The withdrawal
 * right falls away for goods made to the consumer's specification only if the
 * consumer was told BEFORE ordering. The returns page already claims "dat ziet
 * u ook vóór het bestellen" — this is what makes that sentence true.
 *
 * All three answers are rendered and hidden with `hidden`, rather than mounted
 * on click. Conditionally mounting them kept the best document-checklist text
 * on the site out of the HTML entirely: nothing that is never rendered can be
 * crawled, and "waar vindt u die code" is exactly the passage Google's AI
 * Overview for this query family quotes from competitors. `hidden` collapses
 * them for the reader and leaves them in the markup for everyone else.
 */
export default function WhatWeNeed({ service }: { service: ServiceOption }) {
  const needs = SERVICE_NEEDS[service];
  const [source, setSource] = useState<'card' | 'dealer' | 'langs' | null>(null);

  // "Alleen product" asks nothing of anybody; stay out of the way.
  if (!needs.kenteken && !needs.oldKey) return null;

  const cuts = service === 'cut_only' || service === 'cut_and_send' || service === 'mobile_tech';

  return (
    <section className={styles.box} aria-labelledby="wwn-title">
      <h3 id="wwn-title" className={styles.title}>Wat hebben wij van u nodig?</h3>
      <p className={styles.lead}>Voor <strong>{SERVICE_LABEL[service]}</strong> hebben wij dit nodig:</p>

      <ol className={styles.steps}>
        {cuts && (
          <li>
            <b>Uw sleutelcode</b>. Zonder code kunnen wij niet frezen; uit uw kenteken is hij niet af te leiden.
            <div className={styles.where}>
              <span className={styles.whereLabel}>Waar vindt u die code?</span>
              <div className={styles.tabs} role="group" aria-label="Waar vindt u uw sleutelcode">
                <button type="button" className={source === 'card' ? styles.tabOn : styles.tab}
                        aria-pressed={source === 'card'} onClick={() => setSource('card')}>
                  Op de security card
                </button>
                <button type="button" className={source === 'dealer' ? styles.tabOn : styles.tab}
                        aria-pressed={source === 'dealer'} onClick={() => setSource('dealer')}>
                  Via de dealer
                </button>
                <button type="button" className={source === 'langs' ? styles.tabOn : styles.tab}
                        aria-pressed={source === 'langs'} onClick={() => setSource('langs')}>
                  Langskomen
                </button>
              </div>
              <p className={styles.answer} hidden={source !== 'card'}>
                  Bij de auto hoort een <b>security card</b> met de sleutelcode erop. Die zit meestal
                  in het handschoenenkastje, bij de autopapieren. Neem de code daarvan over en geef
                  hem aan ons door.
              </p>
              <p className={styles.answer} hidden={source !== 'langs'}>
                  Liever niet zelf zoeken? Kom langs bij een van onze partners in
                  <b> Amsterdam, Utrecht, Den Haag, Alkmaar of Apeldoorn</b> — daar wordt uw sleutel
                  ter plekke gefreesd en ingeleerd.
              </p>
              <p className={styles.answer} hidden={source !== 'dealer'}>
                  Heeft u de kaart niet meer? Bel de dealer van uw automerk met uw kenteken erbij —
                  zij zoeken de sleutelcode voor u op. Dit is de enige manier om aan een code te
                  komen die u niet al heeft.
              </p>
            </div>
          </li>
        )}
        {needs.oldKey && (
          <li>
            <b>Uw oude sleutel</b> — na uw bestelling krijgt u van ons het adres waar u hem
            naartoe stuurt. Wij zetten de elektronica over en sturen beide sleutels terug.
          </li>
        )}
        {needs.kenteken && !cuts && <li><b>Uw kenteken</b> — dat vragen wij bij het afrekenen.</li>}
      </ol>

      {cuts && (
        <p className={styles.warn}>
          <b>Let op:</b> wij frezen <b>exact de code die u doorgeeft</b>. Een gefreesde sleutel is
          op maat gemaakt — daarvoor geldt de bedenktijd niet en wij kunnen hem niet terugnemen.
          Wij kunnen <b>geen sleutelcode afleiden uit een foto</b>: de code moet van de security card
          of van de dealer komen. Weet u hem niet zeker?
          <a href="https://wa.me/31611751231" className={styles.wa}> App ons eerst</a> of kom langs bij
          een partner — dan frezen wij niets op een code waar twijfel over bestaat.
        </p>
      )}
    </section>
  );
}
