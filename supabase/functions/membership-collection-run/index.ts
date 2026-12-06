import { draftsFromCharges, type ChargeIntentSource, type PeriodIntentDraft } from '../_shared/billing/charge-intent-copy.ts';
import { CollectionChannelNotConfiguredError, type CollectionChannel } from '../_shared/billing/collection-channel.ts';
import {
  acceptChannelObservation,
  settleMembershipRail,
  shouldSubmitCollection,
  type MembershipMoneyDecision,
} from '../_shared/billing/membership-collection-policy.ts';
import {
  buildDigest,
  classifyForReminder,
  digestEmailHtml,
  digestEmailSubject,
  reminderEmailHtml,
  reminderEmailSubject,
  reminderPeriod,
  shouldEmailInvoice,
  type DigestLine,
} from '../_shared/billing/membership-notices.ts';
import { invoiceEmailHtml, invoiceEmailSubject, type SendEmailInput, type SendEmailResult } from '../_shared/billing/mailer.ts';

export interface CollectionIntentRow {
  id: string;
  method: 'automatic_collection' | 'qr_invoice' | null;
  clientActive: boolean;
  mandateStatus: string | null;
  intentStatus: string;
  hasCollectionRequest: boolean;
  stopped: boolean;
}

export interface MandatePollRow {
  id: string;
  externalRef: string | null;
  channelStatusAt: string | null;
}

export interface SubmittedCollectionRow {
  requestId: string;
  intentId: string;
  externalRef: string | null;
  channelStatusAt: string | null;
  intentStatus: string;
  chargeIntentId: string | null;
  subjectId: string;
  clientId: string;
  hasConfirmedSignal: boolean;
  hasReversedSignal: boolean;
  confirmedSource: 'collection_channel' | 'accounting_reconciliation' | null;
}

export interface CollectionRunDeps {
  channel: CollectionChannel;
  authorize(secret: string | null): Promise<boolean>;
  listCharges(): Promise<ChargeIntentSource[]>;
  listCopiedChargeIds(): Promise<string[]>;
  insertDrafts(drafts: PeriodIntentDraft[]): Promise<void>;
  listIntents(): Promise<CollectionIntentRow[]>;
  issueInvoice(intentId: string): Promise<void>;
  submitCollection(intentId: string): Promise<void>;
  listMandates(): Promise<MandatePollRow[]>;
  applyMandate(id: string, status: string, observedAt: string, failureReason: string | null): Promise<void>;
  listSubmitted(): Promise<SubmittedCollectionRow[]>;
  applyCollection(
    row: SubmittedCollectionRow,
    decision: MembershipMoneyDecision,
    requestStatus: string,
  ): Promise<void>;
  /** User Story 6. Optional so older wiring and tests keep working. */
  notices?: NoticeDeps;
}

// ---------------------------------------------------------------------------
// User Story 6 (spec Session 2026-12-06): invoice email, reminder, Admin list
// ---------------------------------------------------------------------------

export type NoticeKind = 'invoice_email' | 'reminder';

export interface NoticeClaim {
  intentId: string;
  claimKind: 'month' | 'cancel_fee';
  periodKey: string;
  intentStatus: string;
  amount: number;
  currency: string;
  createdAt: string;
  documentNr: string | null;
  documentExternalId: string | null;
  clientName: string | null;
  clientEmail: string | null;
  clientActive: boolean;
}

export interface NoticeDeps {
  now(): Date;
  noticesFrom(): Promise<string | null>;
  listClaims(): Promise<NoticeClaim[]>;
  listNotices(): Promise<Array<{ intentId: string; kind: NoticeKind; status: 'sent' | 'failed' }>>;
  listDigests(periodKey: string): Promise<Array<{ periodKey: string; adminId: string; status: 'sent' | 'failed' }>>;
  listAdmins(): Promise<Array<{ id: string; email: string | null; name: string | null }>>;
  fetchPdf(externalId: string): Promise<{ fileName: string; bytes: Uint8Array }>;
  send(input: SendEmailInput): Promise<SendEmailResult>;
  recordNotice(intentId: string, kind: NoticeKind, status: 'sent' | 'failed', error: string | null): Promise<void>;
  recordDigest(
    periodKey: string,
    adminId: string,
    status: 'sent' | 'failed',
    openCount: number,
    openTotal: number,
    error: string | null,
  ): Promise<void>;
}

export interface NoticeResult {
  invoiceEmails: number;
  reminders: number;
  digests: number;
  noticeFailures: number;
}

function errorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  // Never keep a recipient address in the stored error (constitution §IV).
  return text.replace(/[^\s@<>"']+@[^\s@<>"']+/g, '[address]').slice(0, 500);
}

/**
 * Sends one client email for a claim and records it. Returns true when sent.
 * Every failure is recorded as `failed` and retried on the next hourly run.
 */
async function sendClaimNotice(
  deps: NoticeDeps,
  claim: NoticeClaim,
  kind: NoticeKind,
  build: (attachment: { filename: string; bytes: Uint8Array }) => SendEmailInput,
): Promise<boolean> {
  try {
    if (!claim.clientEmail) {
      await deps.recordNotice(claim.intentId, kind, 'failed', 'no_email');
      return false;
    }
    const pdf = await deps.fetchPdf(claim.documentExternalId as string);
    const result = await deps.send(build({
      filename: pdf.fileName || `${claim.documentNr ?? 'invoice'}.pdf`,
      bytes: pdf.bytes,
    }));
    if (result.sent) {
      await deps.recordNotice(claim.intentId, kind, 'sent', null);
      return true;
    }
    await deps.recordNotice(claim.intentId, kind, 'failed', errorText(result.error ?? 'not_sent'));
    return false;
  } catch (error) {
    try {
      await deps.recordNotice(claim.intentId, kind, 'failed', errorText(error));
    } catch {
      // Recording failed too; the next run retries because no `sent` row exists.
    }
    return false;
  }
}

/**
 * Invoice email, then reminder, then the Admin list. Each step is isolated so
 * one failure never stops the others. Writes only notice and digest rows: no
 * claim, charge intent, collection or Membership (FR-037).
 */
export async function runNoticeSteps(deps: NoticeDeps): Promise<NoticeResult> {
  const result: NoticeResult = { invoiceEmails: 0, reminders: 0, digests: 0, noticeFailures: 0 };

  let claims: NoticeClaim[];
  let noticesFrom: string | null;
  let notices: Awaited<ReturnType<NoticeDeps['listNotices']>>;
  try {
    [claims, noticesFrom, notices] = await Promise.all([deps.listClaims(), deps.noticesFrom(), deps.listNotices()]);
  } catch {
    result.noticeFailures += 1;
    return result;
  }
  const status = new Map<string, 'sent' | 'failed'>();
  for (const notice of notices) status.set(`${notice.intentId}|${notice.kind}`, notice.status);

  // 1. Invoice email (FR-015).
  for (const claim of claims) {
    if (!shouldEmailInvoice(claim, noticesFrom)) continue;
    if (status.get(`${claim.intentId}|invoice_email`) === 'sent') continue;
    const sent = await sendClaimNotice(deps, claim, 'invoice_email', (attachment) => ({
      to: claim.clientEmail as string,
      subject: invoiceEmailSubject(claim.documentNr),
      html: invoiceEmailHtml({
        name: claim.clientName,
        documentNr: claim.documentNr,
        total: claim.amount,
        currency: claim.currency,
      }),
      attachments: [attachment],
    }));
    status.set(`${claim.intentId}|invoice_email`, sent ? 'sent' : 'failed');
    if (sent) result.invoiceEmails += 1;
    else result.noticeFailures += 1;
  }

  const period = reminderPeriod(deps.now());
  if (!period) return result;

  // 2. Reminder on the 20th (FR-032, FR-033, FR-035, FR-036).
  for (const claim of claims) {
    if (classifyForReminder(claim, period) !== 'remind') continue;
    if (!claim.documentExternalId) continue;
    if (status.get(`${claim.intentId}|reminder`) === 'sent') continue;
    const sent = await sendClaimNotice(deps, claim, 'reminder', (attachment) => ({
      to: claim.clientEmail as string,
      subject: reminderEmailSubject(claim.documentNr),
      html: reminderEmailHtml({
        name: claim.clientName,
        periodKey: period,
        amount: claim.amount,
        currency: claim.currency,
        documentNr: claim.documentNr,
      }),
      attachments: [attachment],
    }));
    status.set(`${claim.intentId}|reminder`, sent ? 'sent' : 'failed');
    if (sent) result.reminders += 1;
    else result.noticeFailures += 1;
  }

  // 3. Admin unpaid list, once per Admin and month (FR-034, FR-035).
  try {
    const lines: DigestLine[] = [];
    for (const claim of claims) {
      const cls = classifyForReminder(claim, period);
      if (cls === 'skip') continue;
      lines.push({
        intentId: claim.intentId,
        clientName: claim.clientName,
        clientEmail: claim.clientEmail,
        clientActive: claim.clientActive,
        amount: claim.amount,
        documentNr: claim.documentNr,
        inProgress: cls === 'in_progress',
        reminderFailed: cls === 'remind' && status.get(`${claim.intentId}|reminder`) !== 'sent',
      });
    }
    const digest = buildDigest(period, lines);
    const [admins, digests] = await Promise.all([deps.listAdmins(), deps.listDigests(period)]);
    const alreadySent = new Set(digests.filter((row) => row.status === 'sent').map((row) => row.adminId));
    for (const admin of admins) {
      if (alreadySent.has(admin.id)) continue;
      try {
        if (!admin.email) {
          await deps.recordDigest(period, admin.id, 'failed', digest.openCount, digest.openTotal, 'no_email');
          result.noticeFailures += 1;
          continue;
        }
        const sent = await deps.send({
          to: admin.email,
          subject: digestEmailSubject(period),
          html: digestEmailHtml(digest),
        });
        await deps.recordDigest(
          period,
          admin.id,
          sent.sent ? 'sent' : 'failed',
          digest.openCount,
          digest.openTotal,
          sent.sent ? null : errorText(sent.error ?? 'not_sent'),
        );
        if (sent.sent) result.digests += 1;
        else result.noticeFailures += 1;
      } catch (error) {
        result.noticeFailures += 1;
        try {
          await deps.recordDigest(period, admin.id, 'failed', digest.openCount, digest.openTotal, errorText(error));
        } catch {
          // Next run retries: no `sent` digest row exists.
        }
      }
    }
  } catch {
    result.noticeFailures += 1;
  }

  return result;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const FAILED_COLLECTION: MembershipMoneyDecision = {
  intentStatus: 'collection_failed',
  signal: null,
  duplicateReceipt: false,
  setPaidAt: false,
  clearPaidAt: false,
};

export async function handleCollectionRun(req: Request, deps: CollectionRunDeps): Promise<Response> {
  const allowed = await deps.authorize(req.headers.get('x-scheduler-secret'));
  if (!allowed) return json({ error: 'unauthorized' }, 401);

  let polled = 0;
  if (deps.channel.isConfigured()) {
    for (const mandate of await deps.listMandates()) {
      if (!mandate.externalRef) continue;
      try {
        const observed = await deps.channel.readMandate(mandate.externalRef);
        if (!acceptChannelObservation(observed.observedAt, mandate.channelStatusAt)) continue;
        await deps.applyMandate(mandate.id, observed.status, observed.observedAt, observed.failureReason);
        polled += 1;
      } catch (error) {
        if (error instanceof CollectionChannelNotConfiguredError) break;
        throw error;
      }
    }
  }

  const charges = await deps.listCharges();
  const copied = new Set(await deps.listCopiedChargeIds());
  const drafts = draftsFromCharges(charges, copied);
  await deps.insertDrafts(drafts);

  const intents = await deps.listIntents();
  let issued = 0;
  let submitted = 0;
  let failed = 0;
  for (const intent of intents) {
    try {
      if (intent.intentStatus === 'pending') {
        await deps.issueInvoice(intent.id);
        issued += 1;
      }
      if (shouldSubmitCollection({ ...intent, channelConfigured: deps.channel.isConfigured() })) {
        await deps.submitCollection(intent.id);
        submitted += 1;
      }
    } catch (error) {
      if (error instanceof CollectionChannelNotConfiguredError) continue;
      failed += 1;
    }
  }

  if (deps.channel.isConfigured()) {
    for (const row of await deps.listSubmitted()) {
      if (!row.externalRef) continue;
      try {
        const observed = await deps.channel.readCollection(row.externalRef);
        if (!acceptChannelObservation(observed.observedAt, row.channelStatusAt)) continue;
        if (observed.status === 'confirmed') {
          const decision = settleMembershipRail({
            invoiceStatus: 'paid',
            intentStatus: row.intentStatus,
            hasConfirmedSignal: row.hasConfirmedSignal,
            hasReversedSignal: row.hasReversedSignal,
            confirmedSource: row.confirmedSource,
            rail: 'collection_channel',
          });
          await deps.applyCollection(row, decision, 'confirmed');
        } else if (observed.status === 'failed' || observed.status === 'rejected') {
          await deps.applyCollection(row, FAILED_COLLECTION, observed.status);
        }
        polled += 1;
      } catch (error) {
        if (error instanceof CollectionChannelNotConfiguredError) break;
        throw error;
      }
    }
  }

  const notices: NoticeResult = deps.notices
    ? await runNoticeSteps(deps.notices)
    : { invoiceEmails: 0, reminders: 0, digests: 0, noticeFailures: 0 };

  return json({ copied: drafts.length, considered: intents.length, issued, submitted, failed, polled, ...notices });
}

if (import.meta.main) {
  const { serveCollectionRun } = await import('./serve.ts');
  serveCollectionRun();
}
