'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { withBase } from '@/lib/base';
import { track } from '@/lib/track';
import { SITE_CONFIG, WHATSAPP_URL } from '@/config/site.config';
import styles from './ChatAgent.module.css';

/*
 * The chat window of the webshop assistant (POST /api/chat). Mounted by the
 * layout only when the chat is switched on.
 *
 * The conversation lives here and in sessionStorage, so it survives a page
 * load while the customer shops; the server keeps a copy in the CRM after
 * every turn. Three things can come back with an answer and are drawn under
 * it: product cards, the contact buttons, and the call-me-back form.
 */

interface Card {
  title: string;
  price: string;
  slug: string;
  path: string;
  image: string | null;
  fit: 'fits' | 'check needed';
}
interface Contact {
  reason: string;
  whatsapp: string;
  phone: string;
  phoneTel: string;
}
interface LeadDraft {
  reason: string;
  brand?: string;
  model?: string;
  year?: string;
  plate?: string;
  problem: string;
  postcode?: string;
}
interface Msg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  cards?: Card[];
  contact?: Contact | null;
  lead?: LeadDraft | null;
  leadSent?: boolean;
}

const MAX_CHARS = 500;
const MAX_TURNS = 12;
const STORE_KEY = 'as24_chat';
const TEASER_KEY = 'as24_chat_teaser';
const TEASER_DELAY_MS = 8000;

const STARTERS = [
  { label: 'Sleutel kwijt', text: 'Ik ben mijn autosleutel kwijt. Wat kan ik doen?' },
  { label: 'Behuizing kapot', text: 'De behuizing van mijn sleutel is kapot. Ik zoek een nieuwe behuizing.' },
  { label: 'Reservesleutel', text: 'Ik wil een reservesleutel voor mijn auto.' },
  { label: 'Verzending en retour', text: 'Hoe werkt verzending en retour?' },
];

const ERRORS: Record<number, string> = {
  413: 'Dat bericht is te lang. Maak het korter (maximaal 500 tekens).',
  429: 'Even geduld: probeer het over een minuut opnieuw.',
};
const ERROR_DEFAULT = 'Het antwoord kwam niet door.';

const OWN_CONTACT: Contact = { reason: 'full', whatsapp: WHATSAPP_URL, phone: SITE_CONFIG.phone, phoneTel: SITE_CONFIG.phoneTel };

/* ── small helpers ────────────────────────────────────────────────────── */

const uid = () => Math.random().toString(36).slice(2, 10);

/** The key of this conversation in the CRM; the server accepts only this shape. */
function newConversationId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = Array.from(bytes, (b: number) => b.toString(16).padStart(2, '0')).join('');
  return `web-${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function loadSaved(): { id: string; messages: Msg[] } | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE_KEY) ?? 'null') as { id?: unknown; messages?: unknown } | null;
    return saved && typeof saved.id === 'string' && Array.isArray(saved.messages) ? { id: saved.id, messages: saved.messages as Msg[] } : null;
  } catch {
    return null;
  }
}

const isPhone = () => window.matchMedia('(max-width: 767px)').matches;

/** The ad click ids the main site keeps in a first-party cookie, so a chat lead can be traced to its ad like any form lead. */
function clickIds(): Record<string, string> {
  try {
    const raw = document.cookie.match(/(?:^|;\s*)as24_clickid=([^;]+)/)?.[1];
    const found = raw ? (JSON.parse(decodeURIComponent(raw)) as Record<string, unknown>) : {};
    return Object.fromEntries(
      ['gclid', 'wbraid', 'gbraid', 'msclkid'].flatMap((k) => (typeof found[k] === 'string' && found[k] ? [[k, found[k] as string]] : [])),
    );
  } catch {
    return {};
  }
}

const ICONS = {
  key: ['M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z', 'M16.5 7.5h.01'],
  send: ['M12 19V5', 'm5 12 7-7 7 7'],
  close: ['M18 6 6 18', 'm6 6 12 12'],
  restart: ['M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5'],
  phone: ['M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z'],
  chevron: ['m9 18 6-6-6-6'],
  check: ['M20 6 9 17l-5-5'],
  chat: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
} as const;

function Icon({ name, size = 20 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

const WhatsAppGlyph = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

/** The assistant's text: blank lines make paragraphs, **…** is bold. Nothing else is interpreted. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i}>
          {para.split('\n').map((line, j) => (
            <Fragment key={j}>
              {j > 0 && <br />}
              {line.split(/(\*\*[^*]+\*\*)/).map((part, k) =>
                part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <strong key={k}>{part.slice(2, -2)}</strong> : part,
              )}
            </Fragment>
          ))}
        </p>
      ))}
    </>
  );
}

/* ── the pieces under an answer ───────────────────────────────────────── */

function ProductCards({ cards, onPick }: { cards: Card[]; onPick: (slug: string) => void }) {
  return (
    <ul className={styles.cards}>
      {cards.map((c) => (
        <li key={c.slug}>
          <Link href={c.path} className={styles.card} onClick={() => onPick(c.slug)}>
            <span className={styles.thumb}>
              {c.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- catalogue photos are plain files, as everywhere else in the shop
                <img src={c.image} alt="" loading="lazy" width={64} height={64} />
              ) : (
                <Icon name="key" size={24} />
              )}
            </span>
            <span className={styles.cardBody}>
              <span className={styles.cardTitle}>{c.title}</span>
              <span className={styles.cardMeta}>
                <span className={styles.price}>{c.price}</span>
                <span className={`${styles.badge} ${c.fit === 'fits' ? styles.fits : styles.check}`}>
                  {c.fit === 'fits' ? 'Past volgens leverancier' : 'Passing controleren'}
                </span>
              </span>
            </span>
            <span className={styles.chev}>
              <Icon name="chevron" size={18} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ContactCard({ contact, title }: { contact: Contact; title?: string }) {
  const emergency = contact.reason === 'emergency';
  return (
    <div className={styles.action}>
      <p className={styles.actionTitle}>{title ?? (emergency ? 'Bel ons direct' : 'Een collega helpt u verder')}</p>
      {emergency && <p className={styles.actionText}>Bij direct gevaar belt u 112.</p>}
      <div className={styles.buttons}>
        <a className={`${styles.btn} ${styles.btnCall}`} href={`tel:${contact.phoneTel}`} onClick={() => track('chat_contact', { via: 'phone' })}>
          <Icon name="phone" size={18} />
          {contact.phone}
        </a>
        <a className={`${styles.btn} ${styles.btnWa}`} href={contact.whatsapp} target="_blank" rel="noopener noreferrer" onClick={() => track('chat_contact', { via: 'whatsapp' })}>
          <WhatsAppGlyph />
          WhatsApp
        </a>
      </div>
    </div>
  );
}

function LeadForm({ draft, conversationId, sent, onSent }: { draft: LeadDraft; conversationId: string; sent: boolean; onSent: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [postcode, setPostcode] = useState(draft.postcode ?? '');
  const [state, setState] = useState<'idle' | 'sending' | 'failed'>('idle');
  const [problem, setProblem] = useState('');

  const car = [draft.brand, draft.model, draft.year].filter(Boolean).join(' ') || draft.plate || '';

  if (sent) {
    return (
      <div className={`${styles.action} ${styles.done}`} role="status">
        <span className={styles.doneIcon}>
          <Icon name="check" size={18} />
        </span>
        <div>
          <p className={styles.actionTitle}>Verstuurd</p>
          <p className={styles.actionText}>Een collega neemt contact met u op via het nummer dat u heeft ingevuld.</p>
        </div>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === 'sending') return;
    if (phone.replace(/\D/g, '').length < 9) {
      setProblem('Vul een geldig telefoonnummer in.');
      return;
    }
    setProblem('');
    setState('sending');
    try {
      /*
       * The root path on purpose, without the shop's base path: the shop is served under the main
       * site, and /api/leads there is the one door every lead comes through (office alert, ad click
       * id, duplicate check). Where the shop runs alone this fails, and the customer gets the phone
       * and WhatsApp buttons instead.
       */
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          source: 'webchat',
          name: name.trim(),
          phone: phone.trim(),
          postcode: postcode.trim(),
          brand: draft.brand,
          model: draft.model,
          year: draft.year,
          service: [draft.problem, draft.plate ? `kenteken ${draft.plate}` : ''].filter(Boolean).join(' · ').slice(0, 110),
          ...clickIds(),
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      // Best effort: the lead is in; this only links the chat to it in the CRM.
      void fetch(withBase('/api/chat/contact'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ conversationId, phone: phone.trim() }),
      }).catch(() => undefined);
      track('chat_lead', { reason: draft.reason });
      onSent();
    } catch {
      setState('failed');
    }
  };

  if (state === 'failed') {
    return <ContactCard contact={OWN_CONTACT} title="Versturen lukt nu niet. Bel of app ons even." />;
  }

  return (
    <form className={styles.action} onSubmit={submit} noValidate>
      <div>
        <p className={styles.actionTitle}>Laat u terugbellen</p>
        <p className={styles.actionText}>{[car, draft.problem].filter(Boolean).join(' · ')}</p>
      </div>
      <label className={styles.field}>
        Telefoonnummer
        <input className={styles.input} type="tel" inputMode="tel" autoComplete="tel" required value={phone} placeholder="06 12 34 56 78" maxLength={20} aria-invalid={Boolean(problem)} onChange={(e) => setPhone(e.target.value)} />
      </label>
      <div className={styles.fieldRow}>
        <label className={styles.field}>
          Naam
          <input className={styles.input} type="text" autoComplete="name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={styles.field}>
          Postcode
          <input className={styles.input} type="text" autoComplete="postal-code" value={postcode} placeholder="1234 AB" maxLength={7} onChange={(e) => setPostcode(e.target.value.toUpperCase())} />
        </label>
      </div>
      {problem && (
        <p className={styles.fieldError} role="alert">
          {problem}
        </p>
      )}
      <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={state === 'sending'}>
        {state === 'sending' ? 'Versturen…' : 'Bel mij terug'}
      </button>
      <p className={styles.actionText}>Wij gebruiken uw gegevens alleen om contact met u op te nemen.</p>
    </form>
  );
}

/* ── the window ───────────────────────────────────────────────────────── */

export default function ChatAgent() {
  const [open, setOpen] = useState(false);
  const [id, setId] = useState('');
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [plate, setPlate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [teaser, setTeaser] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  const userTurns = messages.filter((m) => m.role === 'user').length;
  const full = userTurns >= MAX_TURNS;
  const lastQuestion = messages.map((m) => m.role).lastIndexOf('user');

  // One short invitation per browser session, on a quiet moment.
  useEffect(() => {
    try {
      if (sessionStorage.getItem(TEASER_KEY) === '1') return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => setTeaser(true), TEASER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!id) return;
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify({ id, messages }));
    } catch {
      /* private mode or a full store: the chat still works for this page */
    }
  }, [id, messages]);

  useEffect(() => {
    if (!open) return;
    const phone = isPhone();
    // The existing rule in globals.css moves the WhatsApp pill out of the way.
    document.body.classList.add('as24-chat-open');
    const before = document.body.style.overflow;
    if (phone) document.body.style.overflow = 'hidden';
    else inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('as24-chat-open');
      document.body.style.overflow = before;
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // After an answer, show it from its question down (an answer with cards or a form is taller than the window); otherwise follow the bottom.
  useEffect(() => {
    const log = logRef.current;
    if (!open || !log) return;
    const answered = messages[messages.length - 1]?.role === 'assistant' && !busy && !error;
    const question = answered ? log.querySelector<HTMLElement>('[data-last-question]') : null;
    log.scrollTo({ top: question ? question.offsetTop - 12 : log.scrollHeight });
  }, [open, messages, busy, error]);

  const hideTeaser = () => {
    setTeaser(false);
    try {
      sessionStorage.setItem(TEASER_KEY, '1');
    } catch {
      /* nothing to remember it in */
    }
  };

  const openChat = () => {
    if (!id) {
      const saved = loadSaved();
      setId(saved?.id ?? newConversationId());
      if (saved?.messages.length) setMessages(saved.messages);
    }
    hideTeaser();
    setOpen(true);
    track('chat_open');
  };

  const restart = () => {
    setMessages([]);
    setId(newConversationId());
    setError('');
    setText('');
    setPlate('');
    inputRef.current?.focus();
  };

  const post = async (history: Msg[]) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(withBase('/api/chat'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          conversationId: id,
          page: window.location.pathname,
          messages: history.map(({ role, content }) => ({ role, content })),
        }),
      });
      if (!res.ok) {
        setError(ERRORS[res.status] ?? ERROR_DEFAULT);
        return;
      }
      const data = (await res.json()) as { reply: string; products: Card[]; handover: Contact | null; lead: LeadDraft | null };
      setMessages([...history, { id: uid(), role: 'assistant', content: data.reply, cards: data.products, contact: data.handover, lead: data.lead }]);
    } catch {
      setError(ERROR_DEFAULT);
    } finally {
      setBusy(false);
    }
  };

  const send = (raw: string) => {
    const content = raw.trim().slice(0, MAX_CHARS);
    if (!content || busy || full) return;
    const next: Msg[] = [...messages, { id: uid(), role: 'user', content }];
    setMessages(next);
    setText('');
    if (inputRef.current) inputRef.current.style.height = '';
    track('chat_message', { turn: userTurns + 1 });
    void post(next);
  };

  const sendPlate = (e: React.FormEvent) => {
    e.preventDefault();
    const value = plate.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (value.length < 4) return;
    send(`Mijn kenteken is ${value}`);
    setPlate('');
  };

  const markLeadSent = (msgId: string) => setMessages((list) => list.map((m) => (m.id === msgId ? { ...m, leadSent: true } : m)));

  const pickProduct = (slug: string) => {
    track('chat_product_click', { item_id: slug });
    // On a phone the window covers the page: step aside so the product is visible. The conversation is kept.
    if (isPhone()) setOpen(false);
  };

  if (!open) {
    return (
      <>
        {teaser && (
          <div className={styles.teaser} role="status">
            <button type="button" className={styles.teaserText} onClick={openChat}>
              Zoekt u de juiste sleutel? Ik help u zoeken op kenteken.
            </button>
            <button type="button" className={styles.teaserClose} onClick={hideTeaser} aria-label="Melding sluiten">
              <Icon name="close" size={14} />
            </button>
          </div>
        )}
        <button ref={launcherRef} type="button" className={styles.launcher} aria-expanded="false" aria-controls="chat-agent-panel" onClick={openChat}>
          <span className={styles.launcherIcon}>
            <Icon name="chat" size={20} />
            <span className={styles.online} />
          </span>
          <span className={styles.launcherLabel}>{messages.length ? 'Verder chatten' : 'Hulp nodig?'}</span>
        </button>
      </>
    );
  }

  return (
    <section id="chat-agent-panel" className={styles.panel} role="dialog" aria-label="Chat met de assistent van Autosleutel24">
      <header className={styles.header}>
        <span className={styles.avatar}>
          <Icon name="key" size={20} />
        </span>
        <div className={styles.titles}>
          <strong className={styles.title}>{SITE_CONFIG.name} assistent</strong>
          <span className={styles.status}>
            <span className={styles.statusDot} />
            AI-assistent · antwoordt direct
          </span>
        </div>
        {messages.length > 0 && (
          <button type="button" className={styles.iconBtn} onClick={restart} aria-label="Nieuw gesprek beginnen" title="Nieuw gesprek">
            <Icon name="restart" size={18} />
          </button>
        )}
        <button type="button" className={styles.iconBtn} onClick={() => setOpen(false)} aria-label="Chat sluiten" title="Sluiten">
          <Icon name="close" />
        </button>
      </header>

      <div ref={logRef} className={styles.log} role="log" aria-live="polite" aria-relevant="additions">
        <div className={styles.row}>
          <div className={`${styles.bubble} ${styles.bot}`}>
            <p>Hallo! Ik ben de AI-assistent van {SITE_CONFIG.name}. Ik help u de juiste sleutel, behuizing of afstandsbediening voor uw auto te vinden.</p>
          </div>
        </div>

        {messages.length === 0 && (
          <div className={styles.welcome}>
            <form className={styles.plateCard} onSubmit={sendPlate}>
              <label htmlFor="chat-agent-plate" className={styles.plateLabel}>
                Zoek op kenteken
              </label>
              <div className={styles.plate}>
                <span className={styles.plateNl} aria-hidden="true">
                  NL
                </span>
                <input
                  id="chat-agent-plate"
                  className={styles.plateInput}
                  value={plate}
                  placeholder="12-ABC-3"
                  maxLength={9}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  onChange={(e) => setPlate(e.target.value.toUpperCase())}
                />
                <button type="submit" className={styles.plateGo} disabled={busy || plate.replace(/[^A-Za-z0-9]/g, '').length < 4}>
                  Zoek
                </button>
              </div>
            </form>
            <p className={styles.or}>of kies een onderwerp</p>
            <div className={styles.chips}>
              {STARTERS.map((s) => (
                <button key={s.label} type="button" className={styles.chip} onClick={() => send(s.text)}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={m.id} className={`${styles.row} ${m.role === 'user' ? styles.rowUser : ''}`} data-last-question={i === lastQuestion ? '' : undefined}>
            <div className={`${styles.bubble} ${m.role === 'user' ? styles.user : styles.bot}`}>{m.role === 'user' ? <p>{m.content}</p> : <Rich text={m.content} />}</div>
            {m.cards && m.cards.length > 0 && <ProductCards cards={m.cards} onPick={pickProduct} />}
            {m.lead && <LeadForm draft={m.lead} conversationId={id} sent={Boolean(m.leadSent)} onSent={() => markLeadSent(m.id)} />}
            {m.contact && !m.leadSent && <ContactCard contact={m.contact} />}
          </div>
        ))}

        {busy && (
          <div className={styles.row}>
            <div className={`${styles.bubble} ${styles.bot} ${styles.typing}`} role="status" aria-label="De assistent typt">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}

        {error && (
          <div className={styles.error} role="alert">
            <span>{error}</span>
            <button type="button" className={styles.retry} onClick={() => void post(messages)}>
              Opnieuw proberen
            </button>
          </div>
        )}

        {full && !busy && <ContactCard contact={OWN_CONTACT} title="Dit gesprek is vol. Een collega helpt u graag verder." />}
      </div>

      <form
        className={styles.composer}
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <div className={styles.inputWrap}>
          <label htmlFor="chat-agent-input" className={styles.srOnly}>
            Uw bericht
          </label>
          <textarea
            id="chat-agent-input"
            ref={inputRef}
            className={styles.textarea}
            rows={1}
            maxLength={MAX_CHARS}
            value={text}
            disabled={full}
            placeholder={full ? 'Start een nieuw gesprek' : 'Stel uw vraag…'}
            onChange={(e) => {
              setText(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(text);
              }
            }}
          />
          <button type="submit" className={styles.send} disabled={busy || full || !text.trim()} aria-label="Bericht versturen">
            <Icon name="send" size={18} />
          </button>
        </div>
        <p className={styles.legal}>
          AI-assistent. Dit gesprek wordt bewaard om u te helpen. Deel geen betaalgegevens. <Link href="/privacybeleid">Privacy</Link>
        </p>
      </form>
    </section>
  );
}
