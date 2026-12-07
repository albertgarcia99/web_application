/**
 * kids-collection-run — daily job (feature 013, contracts/backend.md §8).
 * Called by pg_cron with x-scheduler-secret (vault `bexio_scheduler_secret`, as
 * membership-collection-run). Every step is idempotent; a re-run does nothing new.
 *   1. registration PDF / emails still missing
 *   2. what kids_collection_due() lists: missing semester invoice, activation
 *      safety net, day-20 reminder, day-30 late fee
 * Logs carry ids and counts only, no personal data.
 */

import type { KidsEnrolmentBillingRow } from '../_shared/billing/kids-mapper.ts';
import {
  chargeKidsLateFee,
  issueKidsInvoiceAndNotify,
  sendKidsReminder,
  type KidsNotifierDeps,
} from '../_shared/kids/invoice-notifier.ts';
import type { KidsDb } from '../_shared/kids/rest.ts';

export interface KidsCollectionDeps {
  authorize(secret: string | null): Promise<boolean>;
  db: KidsDb;
  now(): Date;
  deliverRegistration(registrationId: string): Promise<unknown>;
  /** Loaded only when something needs Bexio. */
  notifier(): Promise<KidsNotifierDeps>;
  loadEnrolment(enrolmentId: string): Promise<KidsEnrolmentBillingRow | null>;
  log?: (event: Record<string, unknown>) => void;
}

export interface KidsCollectionCounts {
  registrations: number;
  invoices: number;
  activated: number;
  reminders: number;
  late_fees: number;
  errors: number;
}

type DueRow = { enrolment_id: string; action: 'invoice' | 'activate' | 'reminder' | 'late_fee' };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export function createKidsCollectionHandler(deps: KidsCollectionDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    if (!(await deps.authorize(req.headers.get('x-scheduler-secret')))) return json({ error: 'unauthorized' }, 401);

    const counts: KidsCollectionCounts = { registrations: 0, invoices: 0, activated: 0, reminders: 0, late_fees: 0, errors: 0 };
    const fail = (step: string, id: string, err: unknown) => {
      counts.errors += 1;
      deps.log?.({ event: 'kids_collection_step_failed', step, id, error: (err as Error)?.name || 'error' });
    };

    // 1. Registration PDF and emails not yet done.
    const pending = await deps.db.select<{ id: string }>(
      'kids_registrations',
      'or=(pdf_path.is.null,academy_emailed_at.is.null,parent_emailed_at.is.null)&select=id&order=created_at.asc&limit=50',
    );
    for (const reg of pending) {
      try {
        await deps.deliverRegistration(reg.id);
        counts.registrations += 1;
      } catch (err) {
        fail('registration', reg.id, err);
      }
    }

    // 2. Invoices, activation, reminders, late fees.
    const due = (await deps.db.rpc<DueRow[]>('kids_collection_due', { p_now: deps.now().toISOString() })) ?? [];
    let notifier: KidsNotifierDeps | null = null;
    const getNotifier = async () => (notifier ??= await deps.notifier());

    for (const row of due) {
      try {
        if (row.action === 'activate') {
          const e = await deps.loadEnrolment(row.enrolment_id);
          if (!e?.invoice_document_id) continue;
          const res = await deps.db.rpc<{ activated?: boolean }>('activate_kids_enrolment', {
            p_document_id: e.invoice_document_id,
            p_now: deps.now().toISOString(),
          });
          if (res?.activated) counts.activated += 1;
        } else if (row.action === 'invoice') {
          const out = await issueKidsInvoiceAndNotify(await getNotifier(), row.enrolment_id);
          if (out.issued) counts.invoices += 1;
        } else if (row.action === 'reminder') {
          const e = await deps.loadEnrolment(row.enrolment_id);
          if (e && (await sendKidsReminder(await getNotifier(), e))) counts.reminders += 1;
        } else if (row.action === 'late_fee') {
          const out = await chargeKidsLateFee(await getNotifier(), row.enrolment_id);
          if (out.issued) counts.late_fees += 1;
        }
      } catch (err) {
        fail(row.action, row.enrolment_id, err);
      }
    }

    deps.log?.({ event: 'kids_collection_run', ...counts });
    return json(counts);
  };
}
