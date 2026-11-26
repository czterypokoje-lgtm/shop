import { enabledFlows, planMarketing, type Decision, type FlowId, type Mail, type PlanOptions, type Snapshot } from './flows';

/**
 * The only code path that can send a marketing mail. Everything it needs is
 * passed in, so the checks run it with fakes and can prove the switch.
 *
 * Order of work per mail: claim a row in marketing_sends (unique per flow and
 * record), then send. A claim that fails — table missing, row already there
 * from a parallel run — means no send. A send that fails keeps its row marked
 * 'failed': it is reported, not retried, so a broken provider cannot turn into
 * the same customer getting the mail five times.
 */

export interface RunnerDeps {
  env: Record<string, string | undefined>;
  loadSnapshot: () => Promise<Snapshot>;
  planOptions: PlanOptions;
  /** Sends one mail with the given extra headers; true when the provider accepted it. */
  /** Sends one mail; resolves to the provider's message id (truthy) or false. */
  send: (mail: Mail, headers: Record<string, string>) => Promise<string | boolean>;
  /** Inserts the send-log row; false when it could not (conflict or error). */
  claim: (row: { flow: FlowId; ref: string; email: string; sent_at: string }) => Promise<boolean>;
  markFailed: (flow: FlowId, ref: string) => Promise<void>;
  /** Stores the provider's message id on the send row, so delivery events can be joined back. */
  markSent?: (flow: FlowId, ref: string, providerId: string) => Promise<void>;
}

export interface RunResult {
  /** Flows switched on. Empty = the switch is off and nothing was sent. */
  enabled: FlowId[];
  dryRun: boolean;
  decisions: Decision[];
  sent: number;
  failed: number;
}

/** RFC 8058 one-click unsubscribe: Gmail and Yahoo show their own "Afmelden" button with it. */
export function unsubscribeHeaders(unsubscribeUrl: string): Record<string, string> {
  const oneClick = unsubscribeUrl.replace('/afmelden/', '/api/afmelden/');
  return {
    'List-Unsubscribe': `<${oneClick}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}

export async function runMarketing(deps: RunnerDeps, { dryRun = false } = {}): Promise<RunResult> {
  const enabled = enabledFlows(deps.env);
  const decisions = planMarketing(await deps.loadSnapshot(), deps.planOptions);
  const result: RunResult = { enabled, dryRun, decisions, sent: 0, failed: 0 };
  if (dryRun || enabled.length === 0) return result;

  for (const d of decisions) {
    if (d.status !== 'send' || !d.mail || !enabled.includes(d.flow)) continue;
    const claimed = await deps.claim({ flow: d.flow, ref: d.ref, email: d.email, sent_at: new Date().toISOString() });
    if (!claimed) continue;
    const ok = await deps.send(d.mail, unsubscribeHeaders(d.mail.unsubscribeUrl));
    if (ok) {
      result.sent += 1;
      if (typeof ok === 'string' && deps.markSent) await deps.markSent(d.flow, d.ref, ok);
    } else {
      result.failed += 1;
      await deps.markFailed(d.flow, d.ref);
    }
  }
  return result;
}
