import { createContactHandler } from '@/lib/chat/handler';
import { createIpLimiter } from '@/lib/chat/guards';
import { supabaseStore } from '@/lib/chat/store';

/*
 * POST /api/chat/contact: the customer sent the call-me-back form in the chat.
 * Writes their number on the stored conversation so the CRM shows the chat
 * next to the lead. 404 unless the chat is switched on (same switch as /api/chat).
 */
export const dynamic = 'force-dynamic';

export const POST = createContactHandler({
  env: () => process.env,
  ipAllowed: createIpLimiter(5, 60_000),
  store: supabaseStore(process.env),
});
