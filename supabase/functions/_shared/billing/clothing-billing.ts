/**
 * AGC clothing billing (feature 017): one Bexio invoice per client and ordering
 * round, issued when the Admin marks the round as arrived, and the email with
 * the invoice PDF. Same steps as the camp and Kids invoices:
 * contact → find by api_reference or create + issue → billing_documents →
 * operation + event. Bexio unavailable → pending clothing_invoice_issue
 * operation, retried by bexio-reconcile. Every step is idempotent.
 */

import {
  ProviderAuthError,
  ProviderUnavailableError,
  type AccountingProvider,
  type ExternalContactRef,
  type InvoiceInput,
  type ProviderPdf,
} from './accounting-provider.ts';
import {
  profileToContactInput,
  resolveBexioCountryId,
  type AgcProfileRow,
  type BexioConfig,
} from './bexio/bexio-mappers.ts';
import { nextRetryAt } from './financial-service.ts';
import type { RenderedEmail, SendEmailInput, SendEmailResult } from './mailer.ts';
import { clothingCopy } from '../clothing/clothing-copy.ts';

export interface ClothingBillItem {
  slot: string;
  garment: string;
  size: string;
}

export interface ClothingBillLine {
  kind: 'pack' | 'single';
  cut: string;
  recipient_name: string;
  unit_price: number | string;
  items: ClothingBillItem[];
}

/** Shape returned by the SQL function clothing_bill_for_invoice. */
export interface ClothingBillRow {
  id: string;
  round_id: string;
  round_name: string;
  client_id: string;
  total: number | string;
  language: string;
  invoice_document_id: string | null;
  client_first_name: string | null;
  client_name: string;
  client_email: string | null;
  lines: ClothingBillLine[];
}

export interface ClothingDocumentRow {
  id?: string;
  clothing_bill_id: string;
  provider: string;
  external_id: string;
  document_nr: string | null;
  api_reference: string;
  status: string;
  total: number;
  currency: string;
}

export class ClothingNotBillableError extends Error {
  override readonly name = 'ClothingNotBillableError';
}

const cents = (v: number | string | null | undefined) => Math.round(Number(v ?? 0) * 100);

export function clothingApiReference(billId: string): string {
  return `agc:clothing-bill:${billId}`;
}

export function clothingIdempotencyKey(billId: string): string {
  return `clothing-bill:${billId}:invoice:v1`;
}

/** One invoice position per order line; the positions add up to the bill total. */
export function clothingBillToInvoiceInput(
  bill: ClothingBillRow,
  contact: ExternalContactRef,
  config: BexioConfig,
  now: Date = new Date(),
): InvoiceInput {
  const t = clothingCopy(bill.language);
  const lines = bill.lines.map((line) => {
    const items = line.items.map((i) => `${t.garments[i.garment] ?? i.garment} ${i.size}`).join(', ');
    const head = line.kind === 'pack' ? `${t.pack} ${t.cuts[line.cut] ?? line.cut}` : `${t.garments[line.items[0]?.garment] ?? ''} ${t.cuts[line.cut] ?? line.cut}`.trim();
    return {
      text: `${head} – ${line.recipient_name}: ${items}`,
      amount: 1,
      unitPrice: Number(line.unit_price),
    };
  });
  const sum = lines.reduce((acc, l) => acc + cents(l.unitPrice), 0);
  if (lines.length === 0 || sum !== cents(bill.total)) {
    throw new ClothingNotBillableError(`clothing bill ${bill.id}: lines ${sum / 100} do not match total ${bill.total}`);
  }
  const validTo = new Date(now);
  validTo.setUTCDate(validTo.getUTCDate() + (config.payment_term_days ?? 30));
  return {
    apiReference: clothingApiReference(bill.id),
    contact,
    title: t.invoiceTitle(bill.round_name),
    lines,
    currency: 'CHF',
    isValidFrom: now.toISOString().slice(0, 10),
    isValidTo: validTo.toISOString().slice(0, 10),
  };
}

export function clothingArrivedEmail(bill: ClothingBillRow, documentNr: string): RenderedEmail {
  const t = clothingCopy(bill.language);
  const name = (bill.client_first_name || bill.client_name || '').trim();
  return {
    subject: t.arrivedSubject(documentNr),
    html: t.arrivedHtml({ name, round: bill.round_name, total: Number(bill.total).toFixed(2), documentNr }),
  };
}

/** Persistence boundary — mocked in tests, PostgREST (service role) in production. */
export interface ClothingBillingRepo {
  getBill(billId: string): Promise<ClothingBillRow | null>;
  findDocument(billId: string): Promise<ClothingDocumentRow | null>;
  insertDocument(row: ClothingDocumentRow): Promise<ClothingDocumentRow>;
  markInvoiceIssued(billId: string, documentId: string): Promise<void>;
  findOperation(key: string): Promise<{ attempts: number; status: string } | null>;
  upsertOperation(row: Record<string, unknown>): Promise<void>;
  insertEvent(row: Record<string, unknown>): Promise<void>;
  getProfile(userId: string): Promise<AgcProfileRow | null>;
  findContactByUser(userId: string): Promise<{ external_id: string } | null>;
  upsertContact(row: { user_id: string; provider: string; external_id: string; email_snapshot: string }): Promise<void>;
  emailAlreadySent(billId: string, subject: string): Promise<boolean>;
  logEmail(row: Record<string, unknown>): Promise<void>;
}

export interface ClothingBillingDeps {
  provider: AccountingProvider;
  repo: ClothingBillingRepo;
  config: BexioConfig;
  getPdf: (externalId: string) => Promise<ProviderPdf>;
  sendEmail: (input: SendEmailInput) => Promise<SendEmailResult>;
  now?: () => Date;
  log?: (event: Record<string, unknown>) => void;
}

export interface ClothingInvoiceOutcome {
  bill_id: string;
  client_name: string;
  total: number;
  issued: boolean;
  document_nr: string | null;
  emailed: boolean;
  pending: boolean;
  error?: string;
}

async function clothingContact(deps: ClothingBillingDeps, bill: ClothingBillRow): Promise<ExternalContactRef> {
  const { provider, repo, config } = deps;
  const profile = await repo.getProfile(bill.client_id);
  if (!profile?.email) throw new ClothingNotBillableError(`clothing bill ${bill.id} has no billable profile`);
  const stored = await repo.findContactByUser(bill.client_id);
  if (stored) return { externalId: stored.external_id };
  let ref = await provider.findContactByEmail(profile.email);
  if (!ref) {
    const input = profileToContactInput(profile);
    const countryId = resolveBexioCountryId(profile.country_code ?? input.countryCode, config.countries);
    if (countryId) input.countryId = countryId;
    ref = await provider.createContact(input);
  }
  await repo.upsertContact({ user_id: bill.client_id, provider: provider.name, external_id: ref.externalId, email_snapshot: profile.email });
  await repo.insertEvent({ event_type: 'contact.linked', clothing_bill_id: bill.id, details: { provider: provider.name } });
  return ref;
}

/** Issues (or finds) the one invoice of a bill. Idempotent. */
export async function issueInvoiceForClothingBill(
  deps: ClothingBillingDeps,
  billId: string,
): Promise<{ document: ClothingDocumentRow; bill: ClothingBillRow; reused: boolean }> {
  const { provider, repo, config } = deps;
  const now = deps.now?.() ?? new Date();
  const bill = await repo.getBill(billId);
  if (!bill) throw new ClothingNotBillableError(`clothing bill ${billId} was not found`);

  const existing = await repo.findDocument(billId);
  if (existing) {
    if (!bill.invoice_document_id) await repo.markInvoiceIssued(billId, existing.id!);
    return { document: existing, bill, reused: true };
  }
  if (cents(bill.total) <= 0) throw new ClothingNotBillableError(`clothing bill ${billId} has nothing to invoice`);

  const key = clothingIdempotencyKey(billId);
  const apiReference = clothingApiReference(billId);
  const existingOp = await repo.findOperation(key);
  try {
    const contact = await clothingContact(deps, bill);
    let invoice = await provider.findInvoiceByApiReference(apiReference);
    if (!invoice) {
      const draft = await provider.createInvoice(clothingBillToInvoiceInput(bill, contact, config, now));
      invoice = await provider.issueInvoice({ externalId: draft.externalId });
    }
    const document = await repo.insertDocument({
      clothing_bill_id: billId,
      provider: provider.name,
      external_id: invoice.externalId,
      document_nr: invoice.documentNr,
      api_reference: apiReference,
      status: invoice.status === 'unknown' || invoice.status === 'draft' ? 'issued' : invoice.status,
      total: invoice.total,
      currency: 'CHF',
    });
    await repo.markInvoiceIssued(billId, document.id!);
    await repo.upsertOperation({
      kind: 'clothing_invoice_issue',
      idempotency_key: key,
      clothing_bill_id: billId,
      billing_document_id: document.id ?? null,
      status: 'succeeded',
      attempts: (existingOp?.attempts ?? 0) + 1,
      next_retry_at: null,
      last_error: null,
    });
    await repo.insertEvent({
      event_type: 'clothing.invoice.issued',
      clothing_bill_id: billId,
      billing_document_id: document.id ?? null,
      details: { provider: provider.name, document_nr: invoice.documentNr, total: invoice.total },
    });
    deps.log?.({ event: 'clothing_invoice_issued', billId, documentNr: invoice.documentNr });
    return { document, bill, reused: false };
  } catch (err) {
    if (err instanceof ProviderAuthError || err instanceof ProviderUnavailableError) {
      const attempts = (existingOp?.attempts ?? 0) + 1;
      await repo.upsertOperation({
        kind: 'clothing_invoice_issue',
        idempotency_key: key,
        clothing_bill_id: billId,
        status: 'pending',
        attempts,
        next_retry_at: nextRetryAt(attempts, now),
        last_error: err.name,
      });
      deps.log?.({ event: 'clothing_invoice_issue_enqueued', billId, error: err.name, attempts });
    }
    throw err;
  }
}

/** Sends the "arrived" email with the invoice PDF once per bill; true when sent (now or before). */
async function sendArrivedOnce(deps: ClothingBillingDeps, bill: ClothingBillRow, document: ClothingDocumentRow): Promise<boolean> {
  const email = clothingArrivedEmail(bill, document.document_nr ?? '');
  const to = bill.client_email ?? '';
  if (await deps.repo.emailAlreadySent(bill.id, email.subject)) return true;
  let result: SendEmailResult;
  try {
    const pdf = await deps.getPdf(document.external_id);
    result = await deps.sendEmail({
      to,
      subject: email.subject,
      html: email.html,
      attachments: [{ filename: pdf.fileName || `${document.document_nr ?? 'invoice'}.pdf`, bytes: pdf.bytes, contentType: 'application/pdf' }],
    });
  } catch (err) {
    result = { sent: false, error: (err as Error).name || 'send_failed' };
  }
  try {
    await deps.repo.logEmail({
      clothing_bill_id: bill.id,
      notification_type: 'email',
      recipient_type: 'client',
      recipient_email: to,
      message_subject: email.subject,
      status: result.sent ? 'sent' : 'failed',
      error_message: result.error ?? null,
      sent_at: result.sent ? new Date().toISOString() : null,
    });
  } catch {
    deps.log?.({ event: 'clothing_notification_log_failed', billId: bill.id });
  }
  if (!result.sent) deps.log?.({ event: 'clothing_email_failed', billId: bill.id, error: result.error ?? null });
  return result.sent;
}

/** Invoice + email for one bill; provider errors are thrown (used by the reconcile retry queue). */
export async function issueClothingInvoiceAndNotifyOrThrow(deps: ClothingBillingDeps, billId: string): Promise<ClothingInvoiceOutcome> {
  const { document, bill } = await issueInvoiceForClothingBill(deps, billId);
  const emailed = await sendArrivedOnce(deps, bill, document);
  return {
    bill_id: billId,
    client_name: bill.client_name,
    total: Number(bill.total),
    issued: true,
    document_nr: document.document_nr,
    emailed,
    pending: false,
  };
}

/** Invoice + email for one bill. Never throws: the outcome says what happened. */
export async function issueClothingInvoiceAndNotify(deps: ClothingBillingDeps, billId: string): Promise<ClothingInvoiceOutcome> {
  try {
    return await issueClothingInvoiceAndNotifyOrThrow(deps, billId);
  } catch (err) {
    const pending = err instanceof ProviderAuthError || err instanceof ProviderUnavailableError;
    let bill: ClothingBillRow | null = null;
    try { bill = await deps.repo.getBill(billId); } catch { /* keep the original error */ }
    return {
      bill_id: billId,
      client_name: bill?.client_name ?? '',
      total: Number(bill?.total ?? 0),
      issued: false,
      document_nr: null,
      emailed: false,
      pending,
      error: (err as Error).name || 'error',
    };
  }
}

const DOC_SELECT = 'id,clothing_bill_id,provider,external_id,document_nr,api_reference,status,total,currency';

export function createPostgrestClothingRepo(supabaseUrl: string, serviceRoleKey: string, fetchFn: typeof fetch = fetch): ClothingBillingRepo {
  const headers = { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`, 'Content-Type': 'application/json' };

  async function selectOne<T>(table: string, query: string): Promise<T | null> {
    const res = await fetchFn(`${supabaseUrl}/rest/v1/${table}?${query}`, { headers });
    if (!res.ok) throw new Error(`db select ${table} failed: ${res.status}`);
    const rows = (await res.json()) as T[];
    return rows[0] ?? null;
  }

  async function post(path: string, body: unknown, prefer: string, what: string): Promise<Response> {
    const res = await fetchFn(`${supabaseUrl}/rest/v1/${path}`, { method: 'POST', headers: { ...headers, Prefer: prefer }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`db ${what} failed: ${res.status}`);
    return res;
  }

  async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const res = await post(`rpc/${fn}`, args, 'return=representation', `rpc ${fn}`);
    return (await res.json()) as T;
  }

  return {
    getBill: (billId) => rpc<ClothingBillRow | null>('clothing_bill_for_invoice', { p_bill_id: billId }),
    findDocument: (billId) => selectOne('billing_documents', `clothing_bill_id=eq.${billId}&select=${DOC_SELECT}`),
    insertDocument: async (row) => {
      await post('billing_documents', row, 'return=minimal', 'insert billing_documents');
      return (await selectOne<ClothingDocumentRow>('billing_documents', `clothing_bill_id=eq.${row.clothing_bill_id}&select=${DOC_SELECT}`)) ?? row;
    },
    markInvoiceIssued: async (billId, documentId) => {
      await rpc('clothing_mark_invoice_issued', { p_bill_id: billId, p_document_id: documentId });
    },
    findOperation: (key) =>
      selectOne('billing_operations', `idempotency_key=eq.${encodeURIComponent(key)}&select=attempts,status`),
    upsertOperation: async (row) => {
      await post('billing_operations?on_conflict=idempotency_key', row, 'resolution=merge-duplicates', 'upsert billing_operations');
    },
    insertEvent: async (row) => {
      await post('billing_events', row, 'return=minimal', 'insert billing_events');
    },
    getProfile: (userId) =>
      selectOne('profiles', `id=eq.${userId}&select=id,full_name,first_name,last_name,email,phone,address,postal_code,city,country,country_code`),
    findContactByUser: (userId) => selectOne('billing_contacts', `user_id=eq.${userId}&select=external_id`),
    upsertContact: async (row) => {
      await post('billing_contacts?on_conflict=user_id', row, 'resolution=merge-duplicates', 'upsert billing_contacts');
    },
    emailAlreadySent: async (billId, subject) => {
      const row = await selectOne('notifications_log', `clothing_bill_id=eq.${billId}&status=eq.sent&message_subject=eq.${encodeURIComponent(subject)}&select=id`);
      return Boolean(row);
    },
    logEmail: async (row) => {
      await post('notifications_log', row, 'return=minimal', 'insert notifications_log');
    },
  };
}
