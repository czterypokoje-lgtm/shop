'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { loginB2B, logoutB2B } from './actions';
import { TRADE_FROM, TRADE_PERCENT } from '@/lib/trade';

export default function AccountClient({ isB2B, company }: { isB2B: boolean; company?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    
    const res = await loginB2B(email, password);
    if (res.success) {
      setLoading(false);
      router.refresh(); // Reload to see server-side changes
    } else {
      setError(res.error || 'Er is een fout opgetreden.');
      setLoading(false);
    }
  }

  async function handleLogout() {
    setLoading(true);
    await logoutB2B();
    setLoading(false);
    router.refresh();
  }

  if (isB2B) {
    return (
      <div style={{ maxWidth: 480, margin: '4rem auto', padding: '0 1.25rem', textAlign: 'center' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.5rem' }}>
          Welkom{company ? `, ${company}` : ', Vakhandel Partner'}
        </h1>
        <p style={{ color: '#475569', marginBottom: '2rem' }}>
          {company
            ? `Vanaf €${TRADE_FROM} aan artikelen krijgt u tot ${TRADE_PERCENT}% korting. U ziet uw prijs bij elk artikel en in de winkelmand.`
            : 'U bent ingelogd en ziet nu ook de artikelen voor de vakhandel, zoals programmeerapparatuur en Lishi tools.'}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <Link href="/catalogus" style={{
            background: '#16a34a', color: '#fff', fontWeight: 700, fontSize: '1.1rem',
            padding: '1rem', borderRadius: 8, textDecoration: 'none'
          }}>
            Naar de catalogus
          </Link>

          <button onClick={handleLogout} disabled={loading} style={{
            background: '#f1f5f9', color: '#0f172a', fontWeight: 600, fontSize: '1rem',
            padding: '0.8rem', borderRadius: 8, border: '1px solid #cbd5e1', cursor: 'pointer'
          }}>
            Uitloggen
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 480, margin: '4rem auto', padding: '0 1.25rem', textAlign: 'center' }}>
      <h1 style={{ fontSize: '2rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.5rem' }}>
        Inloggen voor de vakhandel
      </h1>
      <p style={{ color: '#475569', marginBottom: '2rem' }}>
        Garage of sleutelmaker? Met een account krijgt u tot {TRADE_PERCENT}% korting vanaf €{TRADE_FROM}. <Link href="/zakelijk-bestellen#aanvragen" style={{ color: 'var(--shop-accent)', fontWeight: 600 }}>Account aanvragen</Link>
      </p>

      <form
        onSubmit={handleLogin}
        style={{
          background: '#fff',
          padding: '2rem',
          borderRadius: 16,
          boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05), 0 2px 4px -1px rgba(0,0,0,0.03)',
          border: '1px solid #e2e8f0',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.25rem',
          textAlign: 'left'
        }}
      >
        {error && (
          <div style={{ padding: '0.75rem', background: '#fef2f2', border: '1px solid #fecaca', color: '#ef4444', borderRadius: 8, fontSize: '0.9rem' }}>
            {error}
          </div>
        )}

        <div>
          <label htmlFor="vak-email" style={{ display: 'block', fontSize: '0.9rem', fontWeight: 600, color: '#1e293b', marginBottom: '0.4rem' }}>
            E-mailadres
          </label>
          <input
            id="vak-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{ width: '100%', padding: '0.75rem', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: '1rem' }}
          />
        </div>

        <div>
          <label htmlFor="vak-code" style={{ display: 'block', fontSize: '0.9rem', fontWeight: 600, color: '#1e293b', marginBottom: '0.4rem' }}>
            Uw code
          </label>
          <input
            id="vak-code"
            type="password"
            required
            placeholder="VAK-…"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{ width: '100%', padding: '0.75rem', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: '1rem' }}
          />
        </div>
        
        <button
          type="submit"
          disabled={loading}
          style={{
            background: 'var(--shop-accent)', color: '#fff', fontWeight: 700, fontSize: '1.1rem',
            padding: '0.8rem', borderRadius: 8, border: 'none', cursor: 'pointer', marginTop: '0.5rem',
            opacity: loading ? 0.7 : 1
          }}
        >
          {loading ? 'Laden...' : 'Inloggen'}
        </button>

        <p style={{ fontSize: '0.85rem', color: '#64748b', textAlign: 'center', marginTop: '1rem' }}>
          Consument? U heeft geen account nodig om te bestellen. <Link href="/catalogus" style={{ color: 'var(--shop-accent)', fontWeight: 600 }}>Ga naar de catalogus</Link>.
        </p>
      </form>
    </div>
  );
}
