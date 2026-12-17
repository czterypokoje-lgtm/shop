'use client';
import { useActionState } from 'react';
import { decideTrade, type DecideState } from './actions';

const button = { minHeight: 48, padding: '.7rem 1.2rem', borderRadius: 8, font: 'inherit', fontWeight: 700, cursor: 'pointer' } as const;

export default function DecideForm({ id, token, approved }: { id: string; token: string; approved: boolean }) {
  const [state, action, pending] = useActionState<DecideState, FormData>(decideTrade, null);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="token" value={token} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.75rem' }}>
        <button name="decision" value="yes" disabled={pending} style={{ ...button, border: 0, background: '#15803d', color: '#fff' }}>{approved ? 'Code opnieuw mailen' : 'Goedkeuren en code mailen'}</button>
        <button name="decision" value="no" disabled={pending} style={{ ...button, border: '1px solid #94a3b8', background: '#fff', color: '#0f172a' }}>{approved ? 'Toegang intrekken' : 'Afwijzen'}</button>
      </div>
      {state && <p role="status" style={{ marginTop: '1rem', fontWeight: 600 }}>{state.message}</p>}
    </form>
  );
}
