import { getShopProducts } from '@/lib/shopCatalog';
import { supabaseKnowledge } from '@/lib/chat/knowledge';
import { GET as kentekenLookup } from '@/app/api/kenteken/route';
import type { PlateResult, ToolDeps } from '@/lib/chat/tools';

/*
 * What the tools read, shared by the two assistants that call them: the
 * shop's own chat (/api/chat) and the ElevenLabs agent (/api/agent/parts,
 * /api/agent/product). One source, so both give the same answer about the
 * same car.
 */

// One reader for all requests of this server instance: it keeps the rows for five minutes.
const knowledge = supabaseKnowledge(process.env);

/**
 * `bucket` keys the plate lookup's own limit (/api/kenteken, per caller).
 * The chat passes the visitor's IP. ElevenLabs calls from its own servers, so
 * the agent routes pass the conversation instead; otherwise every customer of
 * the agent would share one bucket and the thirty-first plate of the hour
 * would fail for everybody.
 */
export function toolDeps(bucket: string): ToolDeps {
  return {
    products: () => getShopProducts(),
    knowledge,
    async lookupPlate(plate): Promise<PlateResult> {
      try {
        // Same handler, same RDW cache and limit.
        const res = await kentekenLookup(
          new Request(`http://internal/api/kenteken?kenteken=${encodeURIComponent(plate)}`, { headers: { 'x-forwarded-for': bucket } }),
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
