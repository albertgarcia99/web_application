/**
 * trip-run — background work of the trips (feature 019). pg_cron calls it every
 * 15 minutes, and the database calls it right after a change, always with
 * x-scheduler-secret. Steps: deadlines, Bexio work, WhatsApp list, emails.
 * Each step can repeat; what fails stays queued for the next run.
 * Logs hold identifiers only.
 */

import type { AccountingProvider, ProviderPdf } from '../_shared/billing/accounting-provider.ts';
import type { BexioConfig } from '../_shared/billing/bexio/bexio-mappers.ts';
import type { EmailAttachment, SendEmailInput, SendEmailResult } from '../_shared/billing/mailer.ts';
import { runTripWork, type TripAction } from '../_shared/billing/trip-billing.ts';
import { json, type KidsDb } from '../_shared/kids/rest.ts';
import { tripEmail, type TripMessage } from '../_shared/trips/trip-copy.ts';

export interface TripRunDeps {
  authorize: (secret: string | null) => Promise<boolean>;
  db: Pick<KidsDb, 'rpc' | 'select' | 'insert'>;
  loadBexio: () => Promise<{ provider: AccountingProvider; config: BexioConfig }>;
  sendEmail: (input: SendEmailInput) => Promise<SendEmailResult>;
  academyEmail: string;
  now: () => Date;
  log?: (event: Record<string, unknown>) => void;
}

/** Bexio work stops here so that the emails still fit in the same run. */
const WORK_BUDGET_MS = 60_000;
const TOTAL_BUDGET_MS = 110_000;

const WITH_INVOICE = new Set(['confirmed', 'invoice_replaced']);

export function createTripRunHandler(deps: TripRunDeps) {
  const log = (event: Record<string, unknown>) => deps.log?.(event);

  async function step(name: string, run: () => Promise<void>): Promise<boolean> {
    try {
      await run();
      return true;
    } catch (err) {
      log({ event: 'trip_step_failed', step: name, error: (err as Error).name });
      return false;
    }
  }

  return async (req: Request): Promise<Response> => {
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    if (!(await deps.authorize(req.headers.get('x-scheduler-secret')))) return json({ error: 'unauthorized' }, 401);

    const started = deps.now().getTime();
    const elapsed = () => deps.now().getTime() - started;
    let provider: AccountingProvider | null = null;
    let worked = 0;
    let sent = 0;
    let failed = 0;
    const results: boolean[] = [];

    results.push(await step('deadlines', async () => {
      await deps.db.rpc('trips_apply_deadlines', { p_now: deps.now().toISOString() });
    }));

    results.push(await step('bexio', async () => {
      const bexio = await deps.loadBexio();
      provider = bexio.provider;
      const work = { ...bexio, db: deps.db, now: deps.now, log };
      while (elapsed() < WORK_BUDGET_MS) {
        const [next] = await deps.db.rpc<{ registration_id: string; action: TripAction }[]>('trip_claim_work', { p_limit: 1 });
        if (!next) break;
        const available = await runTripWork(work, next.registration_id, next.action);
        worked += 1;
        if (!available) break;
      }
    }));

    results.push(await step('whatsapp', async () => {
      await deps.db.rpc('trips_queue_whatsapp_lists', {});
    }));

    async function attachment(message: TripMessage): Promise<EmailAttachment[] | undefined> {
      const doc = message.kind === 'reminder_fee' ? message.fee : WITH_INVOICE.has(message.kind) ? message.invoice : null;
      if (!doc) return undefined;
      if (!provider) throw new Error('bexio_unavailable');
      const pdf: ProviderPdf = await provider.getInvoicePdf({ externalId: doc.external_id });
      return [{ filename: pdf.fileName || `${doc.document_nr ?? 'invoice'}.pdf`, bytes: pdf.bytes, contentType: 'application/pdf' }];
    }

    results.push(await step('messages', async () => {
      while (elapsed() < TOTAL_BUDGET_MS) {
        const [id] = await deps.db.rpc<string[]>('trip_claim_messages', { p_limit: 1 });
        if (!id) break;
        let error: string | null = null;
        try {
          const message = await deps.db.rpc<TripMessage | null>('trip_message_data', { p_message_id: id });
          const to = message?.audience === 'academy' ? deps.academyEmail : message?.to;
          if (!message || !to) throw new Error('no_recipient');
          const email = tripEmail(message);
          const result = await deps.sendEmail({ to, subject: email.subject, html: email.html, attachments: await attachment(message) });
          if (!result.sent) error = 'send_failed';
        } catch (err) {
          error = (err as Error).message.match(/^[a-z_]+$/) ? (err as Error).message : (err as Error).name;
        }
        await deps.db.rpc('trip_finish_message', { p_id: id, p_ok: error === null, p_error: error });
        if (error === null) sent += 1;
        else {
          failed += 1;
          log({ event: 'trip_message_failed', messageId: id, error });
        }
      }
    }));

    const ok = results.every(Boolean);
    log({ event: 'trip_run_done', ok, worked, sent, failed });
    return json({ ok, worked, sent, failed });
  };
}
