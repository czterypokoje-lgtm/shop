'use client';

import { useState } from 'react';
import { track } from '@/lib/track';
import styles from './ChatButton.module.css';

/*
 * Live chat with our ElevenLabs agent, as text.
 *
 * Nothing from ElevenLabs loads until the visitor asks for it: no script, no
 * cookie, no request. The first click shows who they will be talking to (an AI
 * assistant, run by ElevenLabs; EU AI Act art. 50 and GDPR art. 13), the
 * second starts it. The script is served from our own domain
 * (public/vendor, a copy of @elevenlabs/convai-widget-embed@0.18.3, MIT) so
 * no CDN sees the visitor before they start.
 *
 * Off until NEXT_PUBLIC_ELEVENLABS_AGENT_ID is set (the agent id is public;
 * it is in the page either way). Set the agent to text-only and add the shop
 * domain to its allowlist in the ElevenLabs console.
 */
const AGENT_ID = process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID;
const SCRIPT = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/vendor/elevenlabs-convai-widget-embed-0.18.3.js`;
const PRIVACY = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/privacybeleid`;

export default function ChatButton() {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState(false);
  if (!AGENT_ID) return null;

  const start = () => {
    if (open) return;
    setOpen(true);
    track('chat_open');
    document.body.classList.add('as24-chat-open');
    const widget = document.createElement('elevenlabs-convai');
    widget.setAttribute('agent-id', AGENT_ID);
    widget.setAttribute('default-expanded', 'true');
    widget.setAttribute('text-input', 'true');
    document.body.appendChild(widget);
    if (!document.getElementById('el-convai')) {
      const s = document.createElement('script');
      s.id = 'el-convai';
      s.src = SCRIPT;
      s.async = true;
      document.body.appendChild(s);
    }
  };

  if (open) return null;
  if (notice) {
    return (
      <div className={styles.notice} role="dialog" aria-labelledby="chat-notice-title">
        <p id="chat-notice-title" className={styles.noticeTitle}>U chat met een AI-assistent</p>
        <p className={styles.noticeText}>
          Geen medewerker, maar een computerprogramma. Uw berichten worden verwerkt door ElevenLabs en hun
          AI-taalmodel en 6 maanden bewaard. Deel geen bankgegevens of wachtwoorden.{' '}
          <a href={PRIVACY}>Privacybeleid</a>
        </p>
        <div className={styles.noticeActions}>
          <button type="button" className={styles.noticeStart} onClick={start} autoFocus>Chat starten</button>
          <button type="button" className={styles.noticeCancel} onClick={() => setNotice(false)}>Annuleren</button>
        </div>
      </div>
    );
  }
  return (
    <button type="button" onClick={() => setNotice(true)} className={styles.btn} aria-label="Chat met onze AI-assistent">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
      <span className={styles.label}>Chat</span>
    </button>
  );
}
