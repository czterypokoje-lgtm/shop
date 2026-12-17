'use client';
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { getConsentServerSnapshot, getConsentSnapshot, subscribeConsent } from '@/lib/consent';
import { couponEmailSnapshot } from '@/lib/coupon';
import { track } from '@/lib/track';
import CouponSignup, { NOT_ON } from './CouponSignup';
import s from './CouponSignup.module.css';

const SEEN = 'as24:welkom';
const DELAY = 3000;

/**
 * The one pop-up of the shop: €5 off, shortly after a first visitor arrives.
 * Once per browser, never over the cookie question, and a card in the corner
 * (on a phone along the bottom), so the page behind it stays usable.
 */
export default function WelcomePrompt() {
  const path = usePathname();
  const consent = useSyncExternalStore(subscribeConsent, getConsentSnapshot, getConsentServerSnapshot);
  const [open, setOpen] = useState(false);
  const wanted = Boolean(consent) && !NOT_ON.test(path);

  useEffect(() => {
    if (!wanted) return;
    const timer = setTimeout(() => {
      try {
        if (localStorage.getItem(SEEN) || couponEmailSnapshot()) return;
        localStorage.setItem(SEEN, '1');
      } catch { return; } // private mode: it would come back on every page
      setOpen(true);
      track('coupon_popup', { action: 'shown' });
    }, DELAY);
    return () => clearTimeout(timer);
  }, [wanted]);

  if (!open || !wanted) return null;

  return (
    <aside className={s.prompt} aria-label="Welkomstkorting">
      <CouponSignup place="popup" />
      <button type="button" className={s.close} aria-label="Sluiten" onClick={() => { setOpen(false); track('coupon_popup', { action: 'closed' }); }}>×</button>
    </aside>
  );
}
