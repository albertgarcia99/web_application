/**
 * Kids invoice, reminder and late fee with their emails (feature 013, contracts/backend.md §6–§8).
 * Used by kids-admin (assign, retry_invoice), kids-collection-run and bexio-reconcile.
 * Every step is idempotent: emails already logged as sent are not sent again.
 */

import type { ProviderPdf } from '../billing/accounting-provider.ts';
import type { KidsIssueResult } from '../billing/financial-service.ts';
import type { KidsEnrolmentBillingRow } from '../billing/kids-mapper.ts';
import {
  kidsAssignedEmail,
  kidsLateFeeEmail,
  kidsReminderEmail,
  type RenderedEmail,
  type SendEmailInput,
  type SendEmailResult,
} from '../billing/mailer.ts';
import { chf, kidsCopy, swissDate } from './kids-copy.ts';
import type { KidsDb } from './rest.ts';

export interface KidsNotifierDeps {
  db: KidsDb;
  issueInvoice: (enrolmentId: string) => Promise<KidsIssueResult>;
  issueLateFee: (enrolmentId: string) => Promise<KidsIssueResult & { amount: number }>;
  getPdf: (externalId: string) => Promise<ProviderPdf>;
  sendEmail: (input: SendEmailInput) => Promise<SendEmailResult>;
  log?: (event: Record<string, unknown>) => void;
}

export interface KidsInvoiceOutcome {
  issued: boolean;
  document_nr?: string | null;
  emailed?: boolean;
  error?: string;
}

interface GroupRow {
  weekday: number;
  group: { start_time: string; end_time: string } | Array<{ start_time: string; end_time: string }> | null;
}

const hhmm = (t: string) => String(t ?? '').slice(0, 5);
const firstName = (e: KidsEnrolmentBillingRow) => e.guardian_name.trim().split(/\s+/)[0] ?? '';

async function alreadySent(db: KidsDb, enrolmentId: string, subject: string): Promise<boolean> {
  const rows = await db.select(
    'notifications_log',
    `kids_enrolment_id=eq.${enrolmentId}&status=eq.sent&message_subject=eq.${encodeURIComponent(subject)}&select=id`,
  );
  return rows.length > 0;
}

/** Sends once per subject and logs the attempt; true when sent (now or before). */
async function sendOnce(
  deps: KidsNotifierDeps,
  e: KidsEnrolmentBillingRow,
  email: RenderedEmail,
  attachment: { externalId: string; fallbackName: string } | null,
): Promise<boolean> {
  if (await alreadySent(deps.db, e.id, email.subject)) return true;
  let result: SendEmailResult;
  try {
    const attachments = [];
    if (attachment) {
      const pdf = await deps.getPdf(attachment.externalId);
      attachments.push({ filename: pdf.fileName || attachment.fallbackName, bytes: pdf.bytes, contentType: 'application/pdf' });
    }
    result = await deps.sendEmail({ to: e.email, subject: email.subject, html: email.html, attachments });
  } catch (err) {
    result = { sent: false, error: (err as Error).name || 'send_failed' };
  }
  try {
    await deps.db.insert('notifications_log', {
      kids_enrolment_id: e.id,
      notification_type: 'email',
      recipient_type: 'client',
      recipient_email: e.email,
      message_subject: email.subject,
      status: result.sent ? 'sent' : 'failed',
      error_message: result.error ?? null,
      sent_at: result.sent ? new Date().toISOString() : null,
    });
  } catch {
    deps.log?.({ event: 'kids_notification_log_failed', enrolment_id: e.id });
  }
  if (!result.sent) deps.log?.({ event: 'kids_email_failed', enrolment_id: e.id, error: result.error ?? null });
  return result.sent;
}

async function schedule(db: KidsDb, e: KidsEnrolmentBillingRow): Promise<string[]> {
  const rows = await db.select<GroupRow>(
    'kids_enrolment_groups',
    `enrolment_id=eq.${e.id}&select=weekday,group:groups(start_time,end_time)&order=weekday.asc`,
  );
  const days = kidsCopy(e.language).weekdays;
  return rows.map((r) => {
    const g = Array.isArray(r.group) ? r.group[0] : r.group;
    return g ? `${days[r.weekday]} ${hhmm(g.start_time)}–${hhmm(g.end_time)}` : days[r.weekday];
  });
}

/** Semester invoice + "days assigned" email with the invoice PDF. */
export async function issueKidsInvoiceAndNotify(deps: KidsNotifierDeps, enrolmentId: string): Promise<KidsInvoiceOutcome> {
  const { document, enrolment: e } = await deps.issueInvoice(enrolmentId);
  const email = kidsAssignedEmail(e.language, {
    name: firstName(e),
    child: `${e.child_first_name} ${e.child_last_name}`.trim(),
    semester: e.semester_name,
    schedule: await schedule(deps.db, e),
    startWeek: swissDate(e.start_week),
    sessions: Number(e.sessions ?? 0),
    total: chf(e.total_amount),
    documentNr: document.document_nr ?? '',
  });
  const emailed = await sendOnce(deps, e, email, {
    externalId: document.external_id,
    fallbackName: `${document.document_nr ?? 'invoice'}.pdf`,
  });
  return { issued: true, document_nr: document.document_nr, emailed };
}

/** Day-20 reminder: claimed once in the database, released again if the email fails. */
export async function sendKidsReminder(deps: KidsNotifierDeps, e: KidsEnrolmentBillingRow): Promise<boolean> {
  const claimed = await deps.db.rpc<boolean>('kids_claim_reminder', { p_enrolment_id: e.id });
  if (!claimed) return false;
  const email = kidsReminderEmail(e.language, {
    name: firstName(e),
    child: `${e.child_first_name} ${e.child_last_name}`.trim(),
    semester: e.semester_name,
    documentNr: e.invoice_document_nr ?? '',
    total: chf(e.total_amount),
    lateFeePct: String(Number(e.late_fee_pct)),
  });
  let sent = false;
  try {
    sent = await sendOnce(deps, e, email, null);
  } finally {
    if (!sent) await deps.db.rpc('kids_release_reminder', { p_enrolment_id: e.id });
  }
  return sent;
}

/** Day-30 late fee: fee invoice once + email with its PDF. */
export async function chargeKidsLateFee(deps: KidsNotifierDeps, enrolmentId: string): Promise<KidsInvoiceOutcome> {
  const { document, enrolment: e, amount } = await deps.issueLateFee(enrolmentId);
  const email = kidsLateFeeEmail(e.language, {
    name: firstName(e),
    child: `${e.child_first_name} ${e.child_last_name}`.trim(),
    semester: e.semester_name,
    documentNr: e.invoice_document_nr ?? '',
    feeDocumentNr: document.document_nr ?? '',
    fee: chf(amount),
  });
  const emailed = await sendOnce(deps, e, email, {
    externalId: document.external_id,
    fallbackName: `${document.document_nr ?? 'late-fee'}.pdf`,
  });
  return { issued: true, document_nr: document.document_nr, emailed };
}
