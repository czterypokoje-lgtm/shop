import { SITE_CONFIG } from '@/config/site.config';
import { findParts } from '@/lib/chat/tools';
import { toolDeps } from '@/lib/chat/deps';
import { checkShopAgent, conversationId, json, readBody, withinLimits } from '@/lib/agentAuth';

export const dynamic = 'force-dynamic';

/*
 * Tool `find_parts` for the ElevenLabs webshop agent: which parts fit this car?
 *
 * POST /webshop/api/agent/parts
 * Body: { plate? | make + model + year?, key_type?, buttons?, conversation_id }
 *
 * The same findParts as the shop's own chat, so both assistants give the same
 * answer: "fits" only when the supplier's list names this make, model and a
 * year range the car falls in (lib/fitment.ts). The `say` sentences keep the
 * one promise the shop can make: the supplier's list, never "the car starts".
 */

const SAY_FIT = (car: string, titles: string[]) =>
  `Volgens de lijst van de leverancier ${titles.length === 1 ? 'past dit artikel' : 'passen deze artikelen'} bij uw ${car}: ${titles.join('; ')}. Of de sleutel daarna gefreesd en ingeleerd moet worden, staat bij het artikel.`;
const SAY_CHECK =
  'Ik kan niet bevestigen dat dit past. Stuur een foto van uw huidige sleutel via WhatsApp naar 06 11 75 12 31, dan controleert een collega de passing.';

export async function POST(request: Request) {
  const auth = checkShopAgent(request);
  if (!auth.ok) return json({ error: auth.error }, auth.status);
  const body = await readBody(request);
  if (!body) return json({ error: 'Ongeldige aanvraag' }, 400);

  const conversation = conversationId(body);
  const allowed = await withinLimits([
    ...(conversation ? [[`parts-conv:${conversation}`, 10, 3600] as [string, number, number]] : []),
    ['parts-all', 600, 3600],
  ]);
  if (!allowed) return json({ status: 'unavailable', products: [], say: 'Ik kan nu niet zoeken. Zoekt u op de website op merk en model, of stuur een foto van uw sleutel via WhatsApp naar 06 11 75 12 31.' });

  const result = await findParts(body, toolDeps(conversation ? `agent-${conversation}` : 'agent'));
  const car = result.car ? [result.car.make, result.car.model, result.car.year || null].filter(Boolean).join(' ') : null;
  const products = result.products.map((p) => ({ title: p.title, price: p.price, fit: p.fit, url: `${SITE_CONFIG.domain}${p.path}`, slug: p.slug }));
  const fits = products.some((p) => p.fit === 'fits');
  const mixed = fits && products.some((p) => p.fit !== 'fits');

  return json({
    status: result.status,
    car: result.car ?? null,
    products,
    note: result.note,
    say: result.status !== 'ok' ? undefined
      : fits && car ? SAY_FIT(car, products.filter((p) => p.fit === 'fits').slice(0, 3).map((p) => p.title)) + (mixed ? ' Bij de andere artikelen kan ik de passing niet bevestigen.' : '')
      : SAY_CHECK,
  });
}
