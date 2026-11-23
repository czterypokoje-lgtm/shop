import { timingSafeEqual } from 'node:crypto';
import { rateLimit, rateLimitConfigured } from '@/lib/rateLimit';

/*
 * The ElevenLabs webshop agent's routes (/api/agent/parts, /api/agent/product).
 *
 * The agent holds SHOP_AGENT_TOKEN as a workspace secret and sends it as a
 * bearer token; the CRM's order routes check the same token. No token
 * configured (or one shorter than 24 characters) means the routes answer 503:
 * a deployment that forgot the variable serves nobody rather than everybody.
 */

export type AgentAuth = { ok: true } | { ok: false; status: number; error: string };

export function checkShopAgent(request: Request): AgentAuth {
  const secret = process.env.SHOP_AGENT_TOKEN ?? '';
  if (secret.length < 24) return { ok: false, status: 503, error: 'Niet beschikbaar' };
  const header = request.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, status: 401, error: 'Geen toegang' };
  return { ok: true };
}

/** ElevenLabs' conversation id ({{system__conversation_id}} in the tool config); never typed by the model. */
export function conversationId(body: Record<string, unknown>): string | null {
  const v = body.conversation_id;
  return typeof v === 'string' && /^[A-Za-z0-9_-]{6,80}$/.test(v) ? v : null;
}

/**
 * Per conversation and in total. In production a missing limiter refuses: the
 * widget is public, and the plate lookup spends RDW requests.
 */
export async function withinLimits(buckets: [key: string, limit: number, windowSeconds: number][]): Promise<boolean> {
  if (!rateLimitConfigured && process.env.VERCEL_ENV === 'production') return false;
  for (const [key, limit, windowSeconds] of buckets) {
    if (!(await rateLimit(`agent:${key}`, limit, windowSeconds)).ok) return false;
  }
  return true;
}

export async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
