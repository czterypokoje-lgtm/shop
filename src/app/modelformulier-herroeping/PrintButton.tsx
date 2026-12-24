'use client';

export default function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} style={{ background: 'var(--shop-accent)', color: '#fff', border: 0, padding: '.8rem 1.1rem', borderRadius: 'var(--shop-radius)', font: 'inherit', fontWeight: 700, cursor: 'pointer' }}>
      Formulier afdrukken
    </button>
  );
}
