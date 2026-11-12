import { after } from 'next/server';
import { getShopProducts } from '@/lib/shopCatalog';
import { supabaseStore } from '@/lib/chat/store';
import { supabaseKnowledge } from '@/lib/chat/knowledge';
import { GET as kentekenLookup } from '@/app/api/kenteken/route';
import { callAnthropic } from '@/lib/chat/anthropic';
import { createChatHandler } from '@/lib/chat/handler';
import { IP_LIMIT_PER_MINUTE, createIpLimiter, createSpendGuard, monthlyTokenLimit } from '@/lib/chat/guards';
import type { PlateResult, ToolDeps } from '@/lib/chat/tools';

/*
 * POST /api/chat: the webshop chat agent, version 1.
 *
 * Does not exist (404) unless CHAT_AGENT_ENABLED=1 and ANTHROPIC_API_KEY are
 * both set in the environment. The browser carries the conversation; every
 * request holds the whole history and is checked as hostile (lib/chat/guards.ts).
 * The plate lookup reuses the shop's own /api/kenteken handler.
 * After each turn the conversation is saved to the CRM (lib/chat/store.ts),
 * where phone and WhatsApp conversations already are. The server log gets one
 * line with counts and tool names, never the customer's text.
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// One reader for all requests of this server instance: it keeps the rows for five minutes.
const knowledge = supabaseKnowledge(process.env);

function depsFor(ip: string): ToolDeps {
  return {
    products: () => getShopProducts(),
    knowledge,
    async lookupPlate(plate): Promise<PlateResult> {
      try {
        // Same handler, same RDW cache and limit; the caller's IP is passed on so chat visitors do not share one bucket.
        const res = await kentekenLookup(
          new Request(`http://internal/api/kenteken?kenteken=${encodeURIComponent(plate)}`, { headers: { 'x-forwarded-for': ip } }),
        );
        if (res.status === 404) return { ok: false, reason: 'not_found' };
        if (res.status === 400) return { ok: false, reason: 'invalid' };
        const body = (await res.json()) as { success?: boolean; data?: { merk?: string; model?: string; bouwjaar?: string } };
        if (!res.ok || !body.success || !body.data?.merk) return { ok: false, reason: 'unavailable' };
        return { ok: true, make: body.data.merk, model: body.data.model ?? '', year: Number(body.data.bouwjaar) || 0 };
      } catch {
        return { ok: false, reason: 'unavailable' };
      }
    },
  };
}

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
