import { after } from 'next/server';
import { supabaseStore } from '@/lib/chat/store';
import { callAnthropic } from '@/lib/chat/anthropic';
import { createChatHandler } from '@/lib/chat/handler';
import { IP_LIMIT_PER_MINUTE, createIpLimiter, createSpendGuard, monthlyTokenLimit } from '@/lib/chat/guards';
import { toolDeps } from '@/lib/chat/deps';

/*
 * POST /api/chat: the webshop chat agent, version 1.
 *
 * Does not exist (404) unless CHAT_AGENT_ENABLED=1 and ANTHROPIC_API_KEY are
 * both set in the environment. The browser carries the conversation; every
 * request holds the whole history and is checked as hostile (lib/chat/guards.ts).
 * The plate lookup reuses the shop's own /api/kenteken handler (lib/chat/deps.ts).
 * After each turn the conversation is saved to the CRM (lib/chat/store.ts),
 * where phone and WhatsApp conversations already are. The server log gets one
 * line with counts and tool names, never the customer's text.
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// The tools' data sources live in lib/chat/deps.ts, shared with the ElevenLabs agent routes.
const depsFor = (ip: string) => toolDeps(ip);

export const POST = createChatHandler({
  env: () => process.env,
  ipAllowed: createIpLimiter(IP_LIMIT_PER_MINUTE, 60_000),
  spend: createSpendGuard(monthlyTokenLimit(process.env)),
  callModel: callAnthropic,
  depsFor,
  log: (line) => console.info('chat', JSON.stringify(line)),
  // The conversation is written to the CRM after the reply has been sent.
  store: supabaseStore(process.env),
  defer: (work) => after(work),
});
