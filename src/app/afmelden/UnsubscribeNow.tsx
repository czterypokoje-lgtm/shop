'use client';

import { startTransition, useActionState, useEffect, useRef } from 'react';
import { SITE_CONFIG } from '@/config/site.config';
import { unsubscribeAction } from './actions';

const box: React.CSSProperties = { background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.5rem 1.25rem' };
const h1: React.CSSProperties = { fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', margin: '0 0 .6rem' };
const p: React.CSSProperties = { color: '#475569', margin: '0 0 .75rem', lineHeight: 1.6 };

/**
 * One click: the click on the link in the mail. The page posts the
 * unsubscribe by itself as soon as it opens; the button is only there for a
 * browser without JavaScript.
 */
export default function UnsubscribeNow({ refId, token }: { refId: string; token: string }) {
  const [state, formAction, pending] = useActionState(unsubscribeAction, null);
  const fired = useRef(false);

  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    const fd = new FormData();
    fd.set('ref', refId);
    fd.set('token', token);
    startTransition(() => formAction(fd));
  }, [formAction, refId, token]);

  if (state?.ok && state.stored) {
    return (
      <div style={box} role="status">
        <h1 style={h1}>U bent afgemeld</h1>
        <p style={p}>Wij sturen {state.email} geen e-mails meer over reservesleutels, batterijen of reviews.</p>
        <p style={{ ...p, margin: 0 }}>E-mails over een bestelling zelf, zoals de bevestiging en de verzending, ontvangt u wel gewoon.</p>
      </div>
    );
  }
  if (state?.ok) {
    return (
      <div style={box} role="alert">
        <h1 style={h1}>Uw afmelding is niet goed opgeslagen</h1>
        <p style={{ ...p, margin: 0 }}>
          Excuses, er ging bij ons iets mis. Stuur een e-mail naar <a href={`mailto:${SITE_CONFIG.email}?subject=Afmelden`}>{SITE_CONFIG.email}</a>, dan melden wij u direct af.
        </p>
      </div>
    );
  }
  if (state && !state.ok) {
    return (
      <div style={box} role="alert">
        <h1 style={h1}>Deze afmeldlink werkt niet</h1>
        <p style={{ ...p, margin: 0 }}>
          De link is niet compleet of niet meer geldig. Wilt u zich afmelden? Stuur een e-mail naar{' '}
          <a href={`mailto:${SITE_CONFIG.email}?subject=Afmelden`}>{SITE_CONFIG.email}</a>, dan regelen wij het direct.
        </p>
      </div>
    );
  }
  return (
    <form action={formAction} style={box}>
      <h1 style={h1}>Afmelden</h1>
      <p style={p}>{pending ? 'Een moment, wij melden u af…' : 'U meldt zich af voor onze e-mails over reservesleutels, batterijen en reviews.'}</p>
      <input type="hidden" name="ref" value={refId} />
      <input type="hidden" name="token" value={token} />
      <noscript>
        <button type="submit" style={{ background: '#0f172a', color: '#fff', border: 0, borderRadius: 8, padding: '.75rem 1.1rem', fontWeight: 700, fontSize: '1rem' }}>
          Afmelden
        </button>
      </noscript>
    </form>
  );
}
