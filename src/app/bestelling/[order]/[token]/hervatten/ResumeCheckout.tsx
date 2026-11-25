'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { CART_KEY, CART_EVENT } from '@/lib/cart';

/** Writes the lines into the basket and moves on to the checkout. Already paid: say so instead. */
export default function ResumeCheckout({ paid, statusHref, lines }: { paid: boolean; statusHref: string; lines: { slug: string; quantity: number; service: string }[] }) {
  const router = useRouter();
  useEffect(() => {
    if (paid || !lines.length) return;
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(lines));
      window.dispatchEvent(new Event(CART_EVENT));
    } catch {}
    router.replace('/afrekenen');
  }, [paid, lines, router]);

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: '2rem 1.25rem 4rem', color: '#0f172a' }}>
      {paid ? (
        <>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800 }}>Deze bestelling is al betaald</h1>
          <p>Er hoeft niets meer te gebeuren. <Link href={statusHref} style={{ color: 'var(--shop-accent)', fontWeight: 700 }}>Bekijk de status van uw bestelling</Link>.</p>
        </>
      ) : (
        <p>Uw winkelmand wordt klaargezet… <Link href="/afrekenen">Ga naar afrekenen</Link>.</p>
      )}
    </div>
  );
}
