import { productDetails } from '@/lib/chat/tools';
import { toolDeps } from '@/lib/chat/deps';
import { SITE_CONFIG } from '@/config/site.config';
import { checkShopAgent, conversationId, json, readBody, withinLimits } from '@/lib/agentAuth';

export const dynamic = 'force-dynamic';

/*
 * Tool `product_details` for the ElevenLabs webshop agent: what is in the box,
 * must it be cut and/or programmed, which services can be added (with price).
 *
 * POST /webshop/api/agent/product   Body: { slug, conversation_id }
 * Same productDetails as the shop's own chat. Says nothing about fitment.
 */
export async function POST(request: Request) {
  const auth = checkShopAgent(request);
  if (!auth.ok) return json({ error: auth.error }, auth.status);
  const body = await readBody(request);
  if (!body) return json({ error: 'Ongeldige aanvraag' }, 400);

  const conversation = conversationId(body);
  const allowed = await withinLimits([
    ...(conversation ? [[`product-conv:${conversation}`, 30, 3600] as [string, number, number]] : []),
    ['product-all', 1200, 3600],
  ]);
  if (!allowed) return json({ status: 'unavailable' });

  const result = await productDetails(body, toolDeps('agent'));
  return json(result.path ? { ...result, url: `${SITE_CONFIG.domain}${result.path}` } : result);
}
