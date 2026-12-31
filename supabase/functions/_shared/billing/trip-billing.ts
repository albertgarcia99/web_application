/**
 * Trip billing (feature 019): the invoice of a registration, its replacement
 * after a medical cancellation, the reminder fee, and closing the invoices of a
 * cancelled registration. Same steps as camps and clothing: contact → find by
 * api_reference or create + issue → record. trip-run holds a lease on the
 * registration, so two runs never work on the same one. Every step can repeat.
 */

import {
  ProviderAuthError,
  ProviderUnavailableError,
  type AccountingProvider,
  type ExternalContactRef,
  type ExternalInvoice,
  type InvoiceInput,
} from './accounting-provider.ts';
import { profileToContactInput, resolveBexioCountryId, type AgcProfileRow, type BexioConfig } from './bexio/bexio-mappers.ts';
import { REMINDER_FEE_CHF } from './reminder-fee.ts';
import { lang } from '../notifications/client-copy.ts';
import { tripCopy, tripDates } from '../trips/trip-copy.ts';
import type { KidsDb } from '../kids/rest.ts';

export type TripAction = 'issue' | 'replace' | 'fee' | 'settle';

interface DocumentRef {
  id: string;
  external_id: string;
  document_nr: string | null;
  status: string;
}

/** Shape returned by the SQL function trip_invoice_data. */
export interface TripInvoiceData {
  id: string;
  client_id: string;
  language: string;
  active: boolean;
  unit_price: number | string;
  total_amount: number | string;
  invoice_version: number;
  due_date: string | null;
  trip_name: string;
  arrival_date: string;
  departure_date: string;
  participants: string[];
  invoice: DocumentRef | null;
  fee: DocumentRef | null;
}

export interface TripBillingDeps {
  provider: AccountingProvider;
  config: BexioConfig;
  db: Pick<KidsDb, 'rpc' | 'select' | 'insert'>;
  now: () => Date;
  log?: (event: Record<string, unknown>) => void;
}

export class TripNotBillableError extends Error {
  override readonly name = 'TripNotBillableError';
}

const cents = (v: number | string) => Math.round(Number(v) * 100);

export const tripInvoiceReference = (id: string, version: number) => `agc:trip-registration:${id}:v${version}`;
export const tripFeeReference = (id: string) => `agc:trip-registration:${id}:fee`;

export function swissToday(now: Date): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zurich' }).format(now);
}

export function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 30 days after issue or 7 days before arrival, whichever comes first (FR-018); never before the issue date. */
export function tripDueDate(issued: string, arrival: string): string {
  const due = [addDays(issued, 30), addDays(arrival, -7)].sort()[0];
  return due < issued ? issued : due;
}

export function tripInvoiceInput(data: TripInvoiceData, contact: ExternalContactRef, today: string): InvoiceInput {
  const l = lang(data.language);
  const t = tripCopy(data.language);
  const lines = data.participants.map((person) => ({
    text: t.invoiceLine(person, tripDates(data, l)),
    amount: 1,
    unitPrice: Number(data.unit_price),
  }));
  if (lines.length === 0 || cents(data.unit_price) * lines.length !== cents(data.total_amount)) {
    throw new TripNotBillableError('participants do not match the total');
  }
  return {
    apiReference: tripInvoiceReference(data.id, data.invoice_version),
    contact,
    title: t.invoiceTitle(data.trip_name),
    lines,
    currency: 'CHF',
    isValidFrom: today,
    isValidTo: tripDueDate(today, data.arrival_date),
  };
}

async function contactOf(deps: TripBillingDeps, clientId: string): Promise<ExternalContactRef> {
  const { provider, config, db } = deps;
  const stored = await db.select<{ external_id: string }>('billing_contacts', `user_id=eq.${clientId}&select=external_id`);
  if (stored[0]) return { externalId: stored[0].external_id };
  const [profile] = await db.select<AgcProfileRow>('profiles',
    `id=eq.${clientId}&select=id,full_name,first_name,last_name,email,phone,address,postal_code,city,country,country_code`);
  if (!profile?.email) throw new TripNotBillableError('client without billing details');
  let ref = await provider.findContactByEmail(profile.email);
  if (!ref) {
    const input = profileToContactInput(profile);
    const countryId = resolveBexioCountryId(profile.country_code ?? input.countryCode, config.countries);
    if (countryId) input.countryId = countryId;
    ref = await provider.createContact(input);
  }
  await db.insert('billing_contacts', { user_id: clientId, provider: provider.name, external_id: ref.externalId, email_snapshot: profile.email });
  return ref;
}

/** Finds the invoice of a reference or creates it, and leaves it issued. */
async function findOrIssue(deps: TripBillingDeps, reference: string, build: () => Promise<InvoiceInput>): Promise<ExternalInvoice> {
  const { provider } = deps;
  const found = await provider.findInvoiceByApiReference(reference);
  if (found && found.status === 'cancelled') throw new TripNotBillableError('invoice was cancelled in Bexio');
  if (found && found.status !== 'draft') return found;
  const draft = found ?? await provider.createInvoice(await build());
  return await provider.issueInvoice({ externalId: draft.externalId });
}

const recordable = (status: ExternalInvoice['status']) => (status === 'unknown' || status === 'draft' ? 'issued' : status);

function record(deps: TripBillingDeps, id: string, kind: 'invoice' | 'fee', invoice: ExternalInvoice, reference: string, due: string | null) {
  return deps.db.rpc<string>('trip_record_document', {
    p_registration_id: id,
    p_kind: kind,
    p_external_id: invoice.externalId,
    p_document_nr: invoice.documentNr,
    p_api_reference: reference,
    p_status: recordable(invoice.status),
    p_total: invoice.total,
    p_due_date: due,
  });
}

const received = (deps: TripBillingDeps, documentId: string, invoice: ExternalInvoice) =>
  deps.db.rpc('trip_record_received', { p_document_id: documentId, p_received: invoice.received, p_status: invoice.status });

const finish = (deps: TripBillingDeps, id: string, outcome: 'done' | 'settled' | 'manual' | 'retry', error: string | null = null) =>
  deps.db.rpc('trip_finish_work', { p_registration_id: id, p_outcome: outcome, p_error: error });

async function issue(deps: TripBillingDeps, data: TripInvoiceData): Promise<void> {
  if (!data.active) return void await finish(deps, data.id, 'done');
  const today = swissToday(deps.now());
  const reference = tripInvoiceReference(data.id, data.invoice_version);
  const invoice = await findOrIssue(deps, reference, async () => tripInvoiceInput(data, await contactOf(deps, data.client_id), today));
  await record(deps, data.id, 'invoice', invoice, reference, tripDueDate(today, data.arrival_date));
}

/** One of several people was cancelled for medical reasons (R-07). */
async function replace(deps: TripBillingDeps, data: TripInvoiceData): Promise<void> {
  if (!data.invoice) return void await finish(deps, data.id, 'done');
  const ref = { externalId: data.invoice.external_id };
  const invoice = await deps.provider.getInvoice(ref);
  if (invoice.status === 'unknown') return void await finish(deps, data.id, 'retry', 'unknown_invoice_status');
  if (invoice.received > 0) {
    await received(deps, data.invoice.id, invoice);
    return void await finish(deps, data.id, 'manual', invoice.status === 'paid' ? null : 'partly_paid');
  }
  await deps.provider.cancelInvoice(ref);
  await deps.db.rpc('trip_invoice_replaced', { p_registration_id: data.id });
}

async function fee(deps: TripBillingDeps, data: TripInvoiceData): Promise<void> {
  if (!data.active || !data.invoice || data.fee) return void await finish(deps, data.id, 'done');
  // Ask Bexio now: the payment may have arrived since the last check (R-06).
  const invoice = await deps.provider.getInvoice({ externalId: data.invoice.external_id });
  if (invoice.status === 'unknown') return void await finish(deps, data.id, 'retry', 'unknown_invoice_status');
  await received(deps, data.invoice.id, invoice);
  if (invoice.status !== 'issued' && invoice.status !== 'partially_paid') return void await finish(deps, data.id, 'done');
  const reference = tripFeeReference(data.id);
  const today = swissToday(deps.now());
  const title = tripCopy(data.language).feeTitle(data.invoice.document_nr ?? '');
  const feeInvoice = await findOrIssue(deps, reference, async () => ({
    apiReference: reference,
    contact: await contactOf(deps, data.client_id),
    title,
    lines: [{ text: title, amount: 1, unitPrice: REMINDER_FEE_CHF }],
    currency: 'CHF',
    isValidFrom: today,
    isValidTo: addDays(today, 10),
  }));
  await record(deps, data.id, 'fee', feeInvoice, reference, null);
}

/** The registration is cancelled: cancel what is unpaid, record what must be refunded. */
async function settle(deps: TripBillingDeps, data: TripInvoiceData): Promise<void> {
  const documents = [data.invoice, data.fee].filter((d): d is DocumentRef => d !== null);
  if (!data.invoice) {
    // Issued in Bexio but not saved before the cancellation.
    const reference = tripInvoiceReference(data.id, data.invoice_version);
    const lost = await deps.provider.findInvoiceByApiReference(reference);
    if (lost && lost.status !== 'cancelled') {
      if (lost.status === 'draft') await deps.provider.issueInvoice({ externalId: lost.externalId });
      const id = await record(deps, data.id, 'invoice', lost, reference, null);
      documents.push({ id, external_id: lost.externalId, document_nr: lost.documentNr, status: lost.status });
    }
  }
  let partly = false;
  for (const doc of documents) {
    const ref = { externalId: doc.external_id };
    const invoice = await deps.provider.getInvoice(ref);
    if (invoice.status === 'unknown') return void await finish(deps, data.id, 'retry', 'unknown_invoice_status');
    if (invoice.received > 0) {
      await received(deps, doc.id, invoice);
      partly = partly || invoice.status === 'partially_paid';
      continue;
    }
    await deps.provider.cancelInvoice(ref);
    await received(deps, doc.id, { ...invoice, status: 'cancelled' });
  }
  // Bexio does not cancel a partly paid invoice: the Admin closes it there.
  await finish(deps, data.id, 'settled', partly ? 'partly_paid' : null);
}

const WORK: Record<TripAction, (deps: TripBillingDeps, data: TripInvoiceData) => Promise<void>> = { issue, replace, fee, settle };

/**
 * Does one piece of claimed work. Returns false when Bexio is not available, so
 * that the caller stops asking for more. Failures are saved and tried again.
 */
export async function runTripWork(deps: TripBillingDeps, registrationId: string, action: TripAction): Promise<boolean> {
  try {
    const data = await deps.db.rpc<TripInvoiceData | null>('trip_invoice_data', { p_registration_id: registrationId });
    if (!data) throw new TripNotBillableError('registration not found');
    await WORK[action](deps, data);
    deps.log?.({ event: 'trip_work_done', registrationId, action });
    return true;
  } catch (err) {
    const error = (err as Error).name || 'error';
    deps.log?.({ event: 'trip_work_failed', registrationId, action, error });
    await finish(deps, registrationId, 'retry', error);
    return !(err instanceof ProviderAuthError || err instanceof ProviderUnavailableError);
  }
}
