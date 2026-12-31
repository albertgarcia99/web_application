/**
 * FinancialService — AGC-facing billing orchestration (T022).
 * Contract: contracts/accounting-provider.md; layering per spec §Architecture.
 *
 * issueInvoiceForBooking(bookingId):
 *   idempotency guard → ensure contact (search/adopt/create, FR-010/011)
 *   → create draft with api_reference → issue → upsert billing_documents
 *   → invoice.issued audit event. Provider failures persist a pending
 *   billing_operations row (deterministic idempotency key) and rethrow (FR-030).
 */

import {
  ProviderAuthError,
  ProviderClientError,
  ProviderUnavailableError,
  type AccountingProvider,
  type ContactInput,
  type ExternalContactRef,
  type InvoiceInput,
} from './accounting-provider.ts';
import {
  bookingToInvoiceInput,
  profileToContactInput,
  resolveBexioCountryId,
  type AgcBookingRow,
  type AgcLessonRow,
  type AgcProfileRow,
  type BexioConfig,
} from './bexio/bexio-mappers.ts';
import {
  campRegistrationToInvoiceInput,
  type CampRegistrationExtraRow,
  type CampRegistrationRow,
} from './camp-mapper.ts';
import {
  membershipPeriodToInvoiceInput,
  type MembershipPeriodIntentRow,
} from './membership-mapper.ts';
import {
  billingAddressContactInput,
  kidsEnrolmentToInvoiceInput,
  kidsInvoiceApiReference,
  kidsLateFeeAmount,
  kidsLateFeeApiReference,
  kidsLateFeeToInvoiceInput,
  type KidsEnrolmentBillingRow,
} from './kids-mapper.ts';

export class BookingNotBillableError extends Error {
  override readonly name = 'BookingNotBillableError';
}

export class CampNotBillableError extends Error {
  override readonly name = 'CampNotBillableError';
}

/** Paid invoices and provider refusals must not be forced cancelled (US5). */
export class InvoiceCancelConflictError extends Error {
  override readonly name = 'InvoiceCancelConflictError';
  constructor(
    message: string,
    readonly code: 'paid' | 'cancel_refused',
  ) {
    super(message);
  }
}

export interface BillingDocumentRow {
  id?: string;
  booking_id?: string | null;
  camp_registration_id?: string | null;
  membership_period_intent_id?: string | null;
  kids_enrolment_id?: string | null;
  clothing_bill_id?: string | null;
  trip_registration_id?: string | null;
  provider: string;
  external_id: string;
  document_nr: string | null;
  api_reference: string;
  status: string;
  total: number;
  currency: string;
}

export interface BillingOperationRow {
  kind: string;
  idempotency_key: string;
  booking_id?: string | null;
  camp_registration_id?: string | null;
  membership_period_intent_id?: string | null;
  kids_enrolment_id?: string | null;
  clothing_bill_id?: string | null;
  billing_document_id?: string | null;
  status: string;
  attempts: number;
  max_attempts?: number;
  next_retry_at?: string | null;
  last_error?: string | null;
}

/** Persistence boundary — mocked in tests, PostgREST (service role) in production. */
export interface BillingRepo {
  getBooking(bookingId: string): Promise<(AgcBookingRow & { status: string; payment_status: string }) | null>;
  getProfile(userId: string): Promise<AgcProfileRow | null>;
  getLesson(lessonCode: string): Promise<AgcLessonRow | null>;
  findDocumentByBooking(bookingId: string): Promise<BillingDocumentRow | null>;
  findContactByUser(userId: string): Promise<{ external_id: string; email_snapshot: string } | null>;
  upsertContact(row: {
    user_id: string;
    provider: string;
    external_id: string;
    email_snapshot: string;
  }): Promise<void>;
  upsertDocument(row: BillingDocumentRow): Promise<BillingDocumentRow>;
  findOperation(idempotencyKey: string): Promise<BillingOperationRow | null>;
  upsertOperation(row: BillingOperationRow): Promise<void>;
  insertEvent(event: {
    event_type: string;
    actor_user_id?: string | null;
    booking_id?: string | null;
    camp_registration_id?: string | null;
    billing_document_id?: string | null;
    details?: Record<string, unknown>;
  }): Promise<void>;
  cancelBooking(bookingId: string): Promise<void>;
  getCampRegistration(registrationId: string): Promise<CampRegistrationRow | null>;
  getCampRegistrationExtras(registrationId: string): Promise<CampRegistrationExtraRow[]>;
  findDocumentByCampRegistration(registrationId: string): Promise<BillingDocumentRow | null>;
  upsertCampDocument(row: BillingDocumentRow & { camp_registration_id: string }): Promise<BillingDocumentRow>;
  cancelCampRegistration(registrationId: string): Promise<void>;
}

export interface FinancialServiceDeps {
  provider: AccountingProvider;
  repo: BillingRepo;
  config: BexioConfig;
  now?: () => Date;
}

export interface IssueInvoiceResult {
  document: BillingDocumentRow;
  reused: boolean;
}

export interface CancelInvoiceResult {
  document: BillingDocumentRow | null;
  reused: boolean;
  outcome: 'cancelled';
}

function log(event: Record<string, unknown>): void {
  console.log(JSON.stringify({ component: 'financial-service', ...event }));
}

function billingContactInput(profile: AgcProfileRow, config: BexioConfig): ContactInput {
  const input = profileToContactInput(profile);
  const countryId = resolveBexioCountryId(profile.country_code ?? input.countryCode, config.countries);
  if (countryId) input.countryId = countryId;
  return input;
}

/** Exponential backoff for the retry queue: 2^n minutes, capped at 4h. */
export function nextRetryAt(attempts: number, now: Date): string {
  const minutes = Math.min(2 ** attempts, 240);
  return new Date(now.getTime() + minutes * 60_000).toISOString();
}

export async function issueInvoiceForBooking(
  deps: FinancialServiceDeps,
  bookingId: string,
): Promise<IssueInvoiceResult> {
  const { provider, repo, config } = deps;
  const now = deps.now?.() ?? new Date();
  const idempotencyKey = `booking:${bookingId}:invoice:v1`;

  // Idempotency layer 1: local document anchor (R-05).
  const existingDoc = await repo.findDocumentByBooking(bookingId);
  if (existingDoc) return { document: existingDoc, reused: true };

  // Idempotency layer 2: a previously succeeded operation.
  const existingOp = await repo.findOperation(idempotencyKey);
  if (existingOp?.status === 'succeeded') {
    const doc = await repo.findDocumentByBooking(bookingId);
    if (doc) return { document: doc, reused: true };
  }

  const booking = await repo.getBooking(bookingId);
  if (!booking || booking.status === 'cancelled' || booking.payment_status === 'cancelled') {
    throw new BookingNotBillableError(`booking ${bookingId} is not in a billable state`);
  }
  const [profile, lesson] = await Promise.all([
    repo.getProfile(booking.user_id),
    booking.lesson_code ? repo.getLesson(booking.lesson_code) : Promise.resolve(null),
  ]);
  if (!profile?.email) throw new BookingNotBillableError(`booking ${bookingId} has no billable profile`);
  if (!lesson) throw new BookingNotBillableError(`booking ${bookingId} has no priced lesson`);

  try {
    // Ensure contact: stored mapping → email search/adopt → create (R-04).
    let contactRef: ExternalContactRef | null = null;
    const storedContact = await repo.findContactByUser(booking.user_id);
    const contactInput = billingContactInput(profile, config);
    if (storedContact) {
      contactRef = { externalId: storedContact.external_id };
      try {
        await provider.updateContact(contactRef, contactInput);
      } catch (err) {
        log({ event: 'contact_update_failed', error: (err as Error).name });
      }
    } else {
      contactRef = await provider.findContactByEmail(profile.email);
      if (!contactRef) {
        contactRef = await provider.createContact(contactInput);
      }
      await repo.upsertContact({
        user_id: booking.user_id,
        provider: provider.name,
        external_id: contactRef.externalId,
        email_snapshot: profile.email,
      });
      await repo.insertEvent({
        event_type: 'contact.linked',
        booking_id: bookingId,
        details: { provider: provider.name },
      });
    }

    // Idempotency layer 3: lost-response recovery via api_reference (R-05).
    const apiReference = `agc:booking:${bookingId}`;
    let invoice = await provider.findInvoiceByApiReference(apiReference);
    if (!invoice) {
      const input = bookingToInvoiceInput(booking, lesson, contactRef, config, now);
      const draft = await provider.createInvoice(input);
      invoice = await provider.issueInvoice({ externalId: draft.externalId });
    }

    const document = await repo.upsertDocument({
      booking_id: bookingId,
      provider: provider.name,
      external_id: invoice.externalId,
      document_nr: invoice.documentNr,
      api_reference: apiReference,
      status: invoice.status === 'unknown' ? 'issued' : invoice.status,
      total: invoice.total,
      currency: 'CHF',
    });

    await repo.upsertOperation({
      kind: 'invoice_issue',
      idempotency_key: idempotencyKey,
      booking_id: bookingId,
      billing_document_id: document.id ?? null,
      status: 'succeeded',
      attempts: (existingOp?.attempts ?? 0) + 1,
      next_retry_at: null,
      last_error: null,
    });
    await repo.insertEvent({
      event_type: 'invoice.issued',
      booking_id: bookingId,
      billing_document_id: document.id ?? null,
      details: { provider: provider.name, document_nr: invoice.documentNr, total: invoice.total },
    });
    log({ event: 'invoice_issued', bookingId, documentNr: invoice.documentNr });
    return { document, reused: false };
  } catch (err) {
    if (err instanceof ProviderAuthError || err instanceof ProviderUnavailableError) {
      // FR-030: enqueue for the worker; the booking itself is unaffected.
      const attempts = (existingOp?.attempts ?? 0) + 1;
      await repo.upsertOperation({
        kind: 'invoice_issue',
        idempotency_key: idempotencyKey,
        booking_id: bookingId,
        status: 'pending',
        attempts,
        next_retry_at: nextRetryAt(attempts, now),
        last_error: err.name,
      });
      log({ event: 'invoice_issue_enqueued', bookingId, error: err.name, attempts });
    }
    throw err;
  }
}

/**
 * Student unpaid-lesson cancel (US5, Decision 2026-08-25).
 * Cancels the AGC booking even when Bexio is down (invoice_cancel is queued).
 * Paid invoices are refused — paid-lesson / membership rules are future specs.
 */
export async function cancelInvoiceForBooking(
  deps: FinancialServiceDeps,
  bookingId: string,
  options: { persistRetryQueue?: boolean } = {},
): Promise<CancelInvoiceResult> {
  const persistRetryQueue = options.persistRetryQueue ?? true;
  const { provider, repo } = deps;
  const now = deps.now?.() ?? new Date();
  const idempotencyKey = `booking:${bookingId}:invoice_cancel:v1`;

  const existingOp = await repo.findOperation(idempotencyKey);
  if (existingOp?.status === 'succeeded') {
    const existing = await repo.findDocumentByBooking(bookingId);
    await repo.cancelBooking(bookingId);
    return { document: existing, reused: true, outcome: 'cancelled' };
  }

  const document = await repo.findDocumentByBooking(bookingId);
  if (!document || document.status === 'cancelled') {
    await repo.cancelBooking(bookingId);
    await repo.upsertOperation({
      kind: 'invoice_cancel',
      idempotency_key: idempotencyKey,
      booking_id: bookingId,
      billing_document_id: document?.id ?? null,
      status: 'succeeded',
      attempts: (existingOp?.attempts ?? 0) + 1,
      next_retry_at: null,
      last_error: null,
    });
    if (document?.status !== 'cancelled') {
      await repo.insertEvent({
        event_type: 'invoice.cancelled',
        booking_id: bookingId,
        billing_document_id: document?.id ?? null,
        details: { reason: document ? 'already_cancelled' : 'no_document' },
      });
    }
    return {
      document: document ?? null,
      reused: document?.status === 'cancelled',
      outcome: 'cancelled',
    };
  }

  if (document.status === 'paid' || document.status === 'partially_paid') {
    throw new InvoiceCancelConflictError(
      'This invoice is already paid. Cancellation after payment is not available here yet.',
      'paid',
    );
  }

  try {
    await provider.cancelInvoice({ externalId: document.external_id });
    const cancelled = await repo.upsertDocument({ ...document, status: 'cancelled' });
    await repo.cancelBooking(bookingId);
    await repo.upsertOperation({
      kind: 'invoice_cancel',
      idempotency_key: idempotencyKey,
      booking_id: bookingId,
      billing_document_id: cancelled.id ?? document.id ?? null,
      status: 'succeeded',
      attempts: (existingOp?.attempts ?? 0) + 1,
      next_retry_at: null,
      last_error: null,
    });
    await repo.insertEvent({
      event_type: 'invoice.cancelled',
      booking_id: bookingId,
      billing_document_id: cancelled.id ?? document.id ?? null,
      details: { provider: provider.name, document_nr: cancelled.document_nr },
    });
    log({ event: 'invoice_cancelled', bookingId, documentNr: cancelled.document_nr });
    return { document: cancelled, reused: false, outcome: 'cancelled' };
  } catch (err) {
    if (err instanceof ProviderClientError) {
      await repo.insertEvent({
        event_type: 'invoice.cancel_refused',
        booking_id: bookingId,
        billing_document_id: document.id ?? null,
        details: { status: err.status },
      });
      throw new InvoiceCancelConflictError(
        'Bexio refused to cancel this invoice. It was not marked cancelled in AGC.',
        'cancel_refused',
      );
    }
    if (err instanceof ProviderAuthError || err instanceof ProviderUnavailableError) {
      await repo.cancelBooking(bookingId);
      if (persistRetryQueue) {
        const attempts = (existingOp?.attempts ?? 0) + 1;
        await repo.upsertOperation({
          kind: 'invoice_cancel',
          idempotency_key: idempotencyKey,
          booking_id: bookingId,
          billing_document_id: document.id ?? null,
          status: 'pending',
          attempts,
          next_retry_at: nextRetryAt(attempts, now),
          last_error: err.name,
        });
        log({ event: 'invoice_cancel_enqueued', bookingId, error: err.name, attempts });
      }
    }
    throw err;
  }
}

export async function issueInvoiceForCampRegistration(
  deps: FinancialServiceDeps,
  registrationId: string,
): Promise<IssueInvoiceResult> {
  const { provider, repo, config } = deps;
  const now = deps.now?.() ?? new Date();
  const idempotencyKey = `camp-registration:${registrationId}:invoice:v1`;

  const existingDoc = await repo.findDocumentByCampRegistration(registrationId);
  if (existingDoc) return { document: existingDoc, reused: true };

  const existingOp = await repo.findOperation(idempotencyKey);
  if (existingOp?.status === 'succeeded') {
    const doc = await repo.findDocumentByCampRegistration(registrationId);
    if (doc) return { document: doc, reused: true };
  }

  const registration = await repo.getCampRegistration(registrationId);
  if (
    !registration ||
    registration.status === 'cancelled' ||
    registration.payment_status === 'cancelled'
  ) {
    throw new CampNotBillableError(`camp registration ${registrationId} is not in a billable state`);
  }
  const [profile, extras] = await Promise.all([
    repo.getProfile(registration.parent_id),
    repo.getCampRegistrationExtras(registrationId),
  ]);
  if (!profile?.email) {
    throw new CampNotBillableError(`camp registration ${registrationId} has no billable profile`);
  }

  try {
    let contactRef: ExternalContactRef | null = null;
    const storedContact = await repo.findContactByUser(registration.parent_id);
    const contactInput = billingContactInput(profile, config);
    if (storedContact) {
      contactRef = { externalId: storedContact.external_id };
      try {
        await provider.updateContact(contactRef, contactInput);
      } catch (err) {
        log({ event: 'contact_update_failed', error: (err as Error).name });
      }
    } else {
      contactRef = await provider.findContactByEmail(profile.email);
      if (!contactRef) {
        contactRef = await provider.createContact(contactInput);
      }
      await repo.upsertContact({
        user_id: registration.parent_id,
        provider: provider.name,
        external_id: contactRef.externalId,
        email_snapshot: profile.email,
      });
      await repo.insertEvent({
        event_type: 'contact.linked',
        camp_registration_id: registrationId,
        details: { provider: provider.name },
      });
    }

    const apiReference = `agc:camp-registration:${registrationId}`;
    let invoice = await provider.findInvoiceByApiReference(apiReference);
    if (!invoice) {
      const input = campRegistrationToInvoiceInput(registration, extras, contactRef, config, now);
      const draft = await provider.createInvoice(input);
      invoice = await provider.issueInvoice({ externalId: draft.externalId });
    }

    const document = await repo.upsertCampDocument({
      camp_registration_id: registrationId,
      booking_id: null,
      provider: provider.name,
      external_id: invoice.externalId,
      document_nr: invoice.documentNr,
      api_reference: apiReference,
      status: invoice.status === 'unknown' ? 'issued' : invoice.status,
      total: invoice.total,
      currency: 'CHF',
    });

    await repo.upsertOperation({
      kind: 'camp_invoice_issue',
      idempotency_key: idempotencyKey,
      camp_registration_id: registrationId,
      billing_document_id: document.id ?? null,
      status: 'succeeded',
      attempts: (existingOp?.attempts ?? 0) + 1,
      next_retry_at: null,
      last_error: null,
    });
    await repo.insertEvent({
      event_type: 'camp.invoice.issued',
      camp_registration_id: registrationId,
      billing_document_id: document.id ?? null,
      details: { provider: provider.name, document_nr: invoice.documentNr, total: invoice.total },
    });
    log({ event: 'camp_invoice_issued', registrationId, documentNr: invoice.documentNr });
    return { document, reused: false };
  } catch (err) {
    if (err instanceof ProviderAuthError || err instanceof ProviderUnavailableError) {
      const attempts = (existingOp?.attempts ?? 0) + 1;
      await repo.upsertOperation({
        kind: 'camp_invoice_issue',
        idempotency_key: idempotencyKey,
        camp_registration_id: registrationId,
        status: 'pending',
        attempts,
        next_retry_at: nextRetryAt(attempts, now),
        last_error: err.name,
      });
      log({ event: 'camp_invoice_issue_enqueued', registrationId, error: err.name, attempts });
    }
    throw err;
  }
}

export async function cancelInvoiceForCampRegistration(
  deps: FinancialServiceDeps,
  registrationId: string,
  options: { persistRetryQueue?: boolean } = {},
): Promise<CancelInvoiceResult> {
  const persistRetryQueue = options.persistRetryQueue ?? true;
  const { provider, repo } = deps;
  const now = deps.now?.() ?? new Date();
  const idempotencyKey = `camp-registration:${registrationId}:invoice_cancel:v1`;

  const existingOp = await repo.findOperation(idempotencyKey);
  if (existingOp?.status === 'succeeded') {
    const existing = await repo.findDocumentByCampRegistration(registrationId);
    await repo.cancelCampRegistration(registrationId);
    return { document: existing, reused: true, outcome: 'cancelled' };
  }

  const document = await repo.findDocumentByCampRegistration(registrationId);
  if (!document || document.status === 'cancelled') {
    await repo.cancelCampRegistration(registrationId);
    await repo.upsertOperation({
      kind: 'camp_invoice_cancel',
      idempotency_key: idempotencyKey,
      camp_registration_id: registrationId,
      billing_document_id: document?.id ?? null,
      status: 'succeeded',
      attempts: (existingOp?.attempts ?? 0) + 1,
      next_retry_at: null,
      last_error: null,
    });
    if (document?.status !== 'cancelled') {
      await repo.insertEvent({
        event_type: 'invoice.cancelled',
        camp_registration_id: registrationId,
        billing_document_id: document?.id ?? null,
        details: { reason: document ? 'already_cancelled' : 'no_document' },
      });
    }
    return {
      document: document ?? null,
      reused: document?.status === 'cancelled',
      outcome: 'cancelled',
    };
  }

  if (document.status === 'paid' || document.status === 'partially_paid') {
    throw new InvoiceCancelConflictError(
      'This invoice is already paid. Cancellation after payment is not available here yet.',
      'paid',
    );
  }

  try {
    await provider.cancelInvoice({ externalId: document.external_id });
    const cancelled = await repo.upsertCampDocument({
      ...document,
      camp_registration_id: registrationId,
      status: 'cancelled',
    });
    await repo.cancelCampRegistration(registrationId);
    await repo.upsertOperation({
      kind: 'camp_invoice_cancel',
      idempotency_key: idempotencyKey,
      camp_registration_id: registrationId,
      billing_document_id: cancelled.id ?? document.id ?? null,
      status: 'succeeded',
      attempts: (existingOp?.attempts ?? 0) + 1,
      next_retry_at: null,
      last_error: null,
    });
    await repo.insertEvent({
      event_type: 'invoice.cancelled',
      camp_registration_id: registrationId,
      billing_document_id: cancelled.id ?? document.id ?? null,
      details: { provider: provider.name, document_nr: cancelled.document_nr },
    });
    log({ event: 'camp_invoice_cancelled', registrationId, documentNr: cancelled.document_nr });
    return { document: cancelled, reused: false, outcome: 'cancelled' };
  } catch (err) {
    if (err instanceof ProviderClientError) {
      await repo.insertEvent({
        event_type: 'invoice.cancel_refused',
        camp_registration_id: registrationId,
        billing_document_id: document.id ?? null,
        details: { status: err.status },
      });
      throw new InvoiceCancelConflictError(
        'Bexio refused to cancel this invoice. It was not marked cancelled in AGC.',
        'cancel_refused',
      );
    }
    if (err instanceof ProviderAuthError || err instanceof ProviderUnavailableError) {
      await repo.cancelCampRegistration(registrationId);
      if (persistRetryQueue) {
        const attempts = (existingOp?.attempts ?? 0) + 1;
        await repo.upsertOperation({
          kind: 'camp_invoice_cancel',
          idempotency_key: idempotencyKey,
          camp_registration_id: registrationId,
          billing_document_id: document.id ?? null,
          status: 'pending',
          attempts,
          next_retry_at: nextRetryAt(attempts, now),
          last_error: err.name,
        });
        log({ event: 'camp_invoice_cancel_enqueued', registrationId, error: err.name, attempts });
      }
    }
    throw err;
  }
}

// --- PostgREST repository (service role; Edge Functions are the only writers) ---

export interface MembershipInvoiceRepo {
  findDocumentByIntent(intentId: string): Promise<BillingDocumentRow | null>;
  findOperation(idempotencyKey: string): Promise<BillingOperationRow | null>;
  getIntent(intentId: string): Promise<MembershipPeriodIntentRow | null>;
  getProfile(userId: string): Promise<AgcProfileRow | null>;
  findContactByUser(userId: string): Promise<{ external_id: string; email_snapshot: string } | null>;
  upsertContact(row: {
    user_id: string;
    provider: string;
    external_id: string;
    email_snapshot: string;
  }): Promise<void>;
  upsertMembershipDocument(row: BillingDocumentRow & { membership_period_intent_id: string }): Promise<BillingDocumentRow>;
  upsertOperation(row: BillingOperationRow): Promise<void>;
  insertEvent(event: {
    event_type: string;
    membership_period_intent_id?: string | null;
    billing_document_id?: string | null;
    details?: Record<string, unknown>;
  }): Promise<void>;
  markIntentInvoiced(intentId: string): Promise<void>;
}

export async function issueInvoiceForMembershipPeriod(
  deps: {
    provider: AccountingProvider;
    repo: MembershipInvoiceRepo;
    config: BexioConfig;
    now?: () => Date;
  },
  intentId: string,
): Promise<IssueInvoiceResult> {
  const { provider, repo, config } = deps;
  const now = deps.now?.() ?? new Date();
  const idempotencyKey = `membership-period:${intentId}:invoice:v1`;
  const existingDoc = await repo.findDocumentByIntent(intentId);
  if (existingDoc) return { document: existingDoc, reused: true };

  const existingOp = await repo.findOperation(idempotencyKey);
  if (existingOp?.status === 'succeeded') {
    const doc = await repo.findDocumentByIntent(intentId);
    if (doc) return { document: doc, reused: true };
  }

  const intent = await repo.getIntent(intentId);
  if (!intent) throw new Error(`membership period ${intentId} was not found`);
  const profile = await repo.getProfile(intent.client_id);
  if (!profile?.email) throw new Error(`membership period ${intentId} has no billable profile`);

  let contactRef: ExternalContactRef | null = null;
  const storedContact = await repo.findContactByUser(intent.client_id);
  const contactInput = billingContactInput(profile, config);
  if (storedContact) {
    contactRef = { externalId: storedContact.external_id };
  } else {
    contactRef = await provider.findContactByEmail(profile.email);
    if (!contactRef) contactRef = await provider.createContact(contactInput);
    await repo.upsertContact({
      user_id: intent.client_id,
      provider: provider.name,
      external_id: contactRef.externalId,
      email_snapshot: profile.email,
    });
  }

  const apiReference = `agc:membership-period:${intentId}`;
  let invoice = await provider.findInvoiceByApiReference(apiReference);
  if (!invoice) {
    const input = membershipPeriodToInvoiceInput(intent, contactRef, config, now);
    const draft = await provider.createInvoice(input);
    invoice = await provider.issueInvoice({ externalId: draft.externalId });
  }

  const document = await repo.upsertMembershipDocument({
    membership_period_intent_id: intentId,
    booking_id: null,
    camp_registration_id: null,
    provider: provider.name,
    external_id: invoice.externalId,
    document_nr: invoice.documentNr,
    api_reference: apiReference,
    status: invoice.status === 'unknown' ? 'issued' : invoice.status,
    total: invoice.total,
    currency: 'CHF',
  });
  await repo.markIntentInvoiced(intentId);
  await repo.upsertOperation({
    kind: 'membership_invoice_issue',
    idempotency_key: idempotencyKey,
    membership_period_intent_id: intentId,
    billing_document_id: document.id ?? null,
    status: 'succeeded',
    attempts: (existingOp?.attempts ?? 0) + 1,
    next_retry_at: null,
    last_error: null,
  });
  await repo.insertEvent({
    event_type: 'membership.invoice.issued',
    membership_period_intent_id: intentId,
    billing_document_id: document.id ?? null,
    details: { provider: provider.name, total: invoice.total },
  });
  return { document, reused: false };
}

export function createPostgrestRepo(supabaseUrl: string, serviceRoleKey: string): BillingRepo {
  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  };

  async function selectOne<T>(table: string, query: string): Promise<T | null> {
    const res = await fetch(`${supabaseUrl}/rest/v1/${table}?${query}`, { headers });
    if (!res.ok) throw new Error(`db select ${table} failed: ${res.status}`);
    const rows = (await res.json()) as T[];
    return rows[0] ?? null;
  }

  async function upsert(table: string, onConflict: string, row: Record<string, unknown>): Promise<void> {
    const res = await fetch(`${supabaseUrl}/rest/v1/${table}?on_conflict=${onConflict}`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify(row),
    });
    if (!res.ok) throw new Error(`db upsert ${table} failed: ${res.status}`);
  }

  return {
    getBooking: (bookingId) =>
      selectOne(
        'bookings',
        `id=eq.${bookingId}&select=id,user_id,lesson_code,lesson_name,booking_date,price,status,payment_status`,
      ),
    getProfile: (userId) =>
      selectOne(
        'profiles',
        `id=eq.${userId}&select=id,full_name,first_name,last_name,email,phone,address,postal_code,city,country,country_code`,
      ),
    getLesson: (lessonCode) =>
      selectOne('lessons', `lesson_code=eq.${lessonCode}&select=lesson_code,name,price_amount`),
    findDocumentByBooking: (bookingId) =>
      selectOne(
        'billing_documents',
        `booking_id=eq.${bookingId}&select=id,booking_id,provider,external_id,document_nr,api_reference,status,total,currency`,
      ),
    findContactByUser: (userId) =>
      selectOne('billing_contacts', `user_id=eq.${userId}&select=external_id,email_snapshot`),
    upsertContact: (row) => upsert('billing_contacts', 'user_id', { ...row }),
    upsertDocument: async (row) => {
      await upsert('billing_documents', 'booking_id', { ...row });
      const saved = await selectOne<BillingDocumentRow>(
        'billing_documents',
        `booking_id=eq.${row.booking_id}&select=id,booking_id,provider,external_id,document_nr,api_reference,status,total,currency`,
      );
      return saved ?? row;
    },
    findOperation: (key) =>
      selectOne(
        'billing_operations',
        `idempotency_key=eq.${encodeURIComponent(key)}&select=kind,idempotency_key,booking_id,camp_registration_id,billing_document_id,status,attempts,next_retry_at,last_error`,
      ),
    upsertOperation: (row) => upsert('billing_operations', 'idempotency_key', { ...row }),
    insertEvent: async (event) => {
      const res = await fetch(`${supabaseUrl}/rest/v1/billing_events`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ details: {}, ...event }),
      });
      if (!res.ok) log({ event: 'event_insert_failed', status: res.status });
    },
    cancelBooking: async (bookingId) => {
      const res = await fetch(
        `${supabaseUrl}/rest/v1/bookings?id=eq.${bookingId}&payment_status=neq.cancelled`,
        {
          method: 'PATCH',
          headers: { ...headers, Prefer: 'return=minimal' },
          body: JSON.stringify({ status: 'cancelled', payment_status: 'cancelled' }),
        },
      );
      if (!res.ok) throw new Error(`db cancel booking failed: ${res.status}`);
    },
    getCampRegistration: (registrationId) =>
      selectOne(
        'camp_registrations',
        `id=eq.${registrationId}&select=id,camp_id,child_id,parent_id,status,payment_status,camp_name,camp_start_date,camp_end_date,camp_schedule_text,child_first_name,child_last_name,parent_full_name,parent_email,base_price,extras_total,total_amount,currency`,
      ),
    getCampRegistrationExtras: async (registrationId) => {
      const res = await fetch(
        `${supabaseUrl}/rest/v1/camp_registration_extras?camp_registration_id=eq.${registrationId}&select=name,price_amount`,
        { headers },
      );
      if (!res.ok) throw new Error(`db select camp_registration_extras failed: ${res.status}`);
      return (await res.json()) as CampRegistrationExtraRow[];
    },
    findDocumentByCampRegistration: (registrationId) =>
      selectOne(
        'billing_documents',
        `camp_registration_id=eq.${registrationId}&select=id,booking_id,camp_registration_id,provider,external_id,document_nr,api_reference,status,total,currency`,
      ),
    upsertCampDocument: async (row) => {
      await upsert('billing_documents', 'camp_registration_id', { ...row, booking_id: row.booking_id ?? null });
      const saved = await selectOne<BillingDocumentRow>(
        'billing_documents',
        `camp_registration_id=eq.${row.camp_registration_id}&select=id,booking_id,camp_registration_id,provider,external_id,document_nr,api_reference,status,total,currency`,
      );
      return saved ?? row;
    },
    cancelCampRegistration: async (registrationId) => {
      const res = await fetch(`${supabaseUrl}/rest/v1/rpc/cancel_camp_registration`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ p_registration_id: registrationId }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`db cancel camp registration failed: ${res.status} ${body}`);
      }
    },
  };
}

type OneOrMany<T> = T | T[] | null | undefined;

function firstOf<T>(value: OneOrMany<T>): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function numberOrNull(value: number | string | null | undefined): number | null {
  return value === null || value === undefined ? null : Number(value);
}

/** Row of membership_period_intents with its subject and charge intent (015). */
export interface MembershipIntentDbRow {
  id: string;
  subject_id: string;
  period_key: string;
  claim_kind: 'month' | 'cancel_fee';
  charge_intent_id: string | null;
  amount: number | string;
  currency: 'CHF';
  status: string;
  collection_subjects: OneOrMany<{
    client_id: string;
    membership_ref: string;
    display_label: string;
  }>;
  membership_charge_intents?: OneOrMany<{
    full_amount: number | string | null;
    discount_amount: number | string | null;
    sessions_in_month: number | null;
    missed_sessions: number | null;
    missed_dates: string[] | null;
  }>;
}

export function membershipIntentFromRow(row: MembershipIntentDbRow | null): MembershipPeriodIntentRow | null {
  const subject = firstOf(row?.collection_subjects);
  if (!row || !subject) return null;
  const charge = firstOf(row.membership_charge_intents);
  const label = row.claim_kind === 'cancel_fee'
    ? `${subject.display_label} reminder fee`
    : subject.display_label;
  return {
    id: row.id,
    subject_id: row.subject_id,
    client_id: subject.client_id,
    membership_ref: subject.membership_ref,
    period_key: row.period_key,
    claim_kind: row.claim_kind,
    charge_intent_id: row.charge_intent_id,
    display_label: label,
    amount: Number(row.amount),
    currency: 'CHF',
    status: row.status,
    full_amount: numberOrNull(charge?.full_amount),
    discount_amount: numberOrNull(charge?.discount_amount),
    sessions_in_month: numberOrNull(charge?.sessions_in_month),
    missed_sessions: numberOrNull(charge?.missed_sessions),
    missed_dates: charge?.missed_dates ?? null,
  };
}

export function createMembershipInvoiceRepo(supabaseUrl: string, serviceRoleKey: string): MembershipInvoiceRepo {
  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  };

  async function selectOne<T>(table: string, query: string): Promise<T | null> {
    const res = await fetch(`${supabaseUrl}/rest/v1/${table}?${query}`, { headers });
    if (!res.ok) throw new Error(`db select ${table} failed: ${res.status}`);
    const rows = (await res.json()) as T[];
    return rows[0] ?? null;
  }

  async function upsert(table: string, onConflict: string, row: Record<string, unknown>): Promise<void> {
    const res = await fetch(`${supabaseUrl}/rest/v1/${table}?on_conflict=${onConflict}`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify(row),
    });
    if (!res.ok) throw new Error(`db upsert ${table} failed: ${res.status}`);
  }

  return {
    findDocumentByIntent: (intentId) =>
      selectOne(
        'billing_documents',
        `membership_period_intent_id=eq.${intentId}&select=id,membership_period_intent_id,provider,external_id,document_nr,api_reference,status,total,currency`,
      ),
    findOperation: (key) =>
      selectOne(
        'billing_operations',
        `idempotency_key=eq.${encodeURIComponent(key)}&select=kind,idempotency_key,membership_period_intent_id,billing_document_id,status,attempts,next_retry_at,last_error`,
      ),
    getIntent: async (intentId) => {
      const row = await selectOne<MembershipIntentDbRow>(
        'membership_period_intents',
        `id=eq.${intentId}&select=id,subject_id,period_key,claim_kind,charge_intent_id,amount,currency,status,collection_subjects(client_id,membership_ref,display_label),membership_charge_intents(full_amount,discount_amount,sessions_in_month,missed_sessions,missed_dates)`,
      );
      return membershipIntentFromRow(row);
    },
    getProfile: (userId) =>
      selectOne(
        'profiles',
        `id=eq.${userId}&select=id,full_name,first_name,last_name,email,phone,address,postal_code,city,country,country_code`,
      ),
    findContactByUser: (userId) =>
      selectOne('billing_contacts', `user_id=eq.${userId}&select=external_id,email_snapshot`),
    upsertContact: (row) => upsert('billing_contacts', 'user_id', { ...row }),
    upsertMembershipDocument: async (row) => {
      await upsert('billing_documents', 'membership_period_intent_id', { ...row });
      const saved = await selectOne<BillingDocumentRow>(
        'billing_documents',
        `membership_period_intent_id=eq.${row.membership_period_intent_id}&select=id,membership_period_intent_id,provider,external_id,document_nr,api_reference,status,total,currency`,
      );
      return saved ?? row;
    },
    upsertOperation: (row) => upsert('billing_operations', 'idempotency_key', { ...row }),
    insertEvent: async (event) => {
      const res = await fetch(`${supabaseUrl}/rest/v1/billing_events`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ details: {}, ...event }),
      });
      if (!res.ok) throw new Error(`db insert billing_events failed: ${res.status}`);
    },
    markIntentInvoiced: async (intentId) => {
      const res = await fetch(
        `${supabaseUrl}/rest/v1/membership_period_intents?id=eq.${intentId}&status=eq.pending`,
        {
          method: 'PATCH',
          headers: { ...headers, Prefer: 'return=minimal' },
          body: JSON.stringify({ status: 'invoiced', updated_at: new Date().toISOString() }),
        },
      );
      if (!res.ok) throw new Error(`db mark membership intent invoiced failed: ${res.status}`);
    },
  };
}

// --- Kids semester enrolment (feature 013, contracts/backend.md §6) ----------

export class KidsNotBillableError extends Error {
  override readonly name = 'KidsNotBillableError';
}

export interface KidsInvoiceRepo {
  getKidsEnrolment(enrolmentId: string): Promise<KidsEnrolmentBillingRow | null>;
  findKidsDocument(apiReference: string): Promise<BillingDocumentRow | null>;
  insertKidsDocument(row: BillingDocumentRow & { kids_enrolment_id: string }): Promise<BillingDocumentRow>;
  findOperation(idempotencyKey: string): Promise<BillingOperationRow | null>;
  upsertOperation(row: BillingOperationRow): Promise<void>;
  getProfile(userId: string): Promise<AgcProfileRow | null>;
  findContactByUser(userId: string): Promise<{ external_id: string; email_snapshot: string } | null>;
  upsertContact(row: { user_id: string; provider: string; external_id: string; email_snapshot: string }): Promise<void>;
  setRegistrationBillingContact(registrationId: string, externalId: string): Promise<void>;
  markInvoiceIssued(enrolmentId: string, documentId: string): Promise<void>;
  markLateFee(enrolmentId: string, documentId: string, amount: number): Promise<void>;
  insertEvent(event: {
    event_type: string;
    kids_enrolment_id: string;
    billing_document_id?: string | null;
    details?: Record<string, unknown>;
  }): Promise<void>;
}

export interface KidsInvoiceDeps {
  provider: AccountingProvider;
  repo: KidsInvoiceRepo;
  config: BexioConfig;
  now?: () => Date;
}

export interface KidsIssueResult extends IssueInvoiceResult {
  enrolment: KidsEnrolmentBillingRow;
}

/**
 * Contact for Kids invoices (R15): a different billing address gets its own
 * Bexio contact, created once and stored on the registration; otherwise the
 * parent's usual contact, as for camps.
 */
async function kidsContact(deps: KidsInvoiceDeps, e: KidsEnrolmentBillingRow): Promise<ExternalContactRef> {
  const { provider, repo, config } = deps;
  if (e.billing_address) {
    if (e.billing_contact_external_id) return { externalId: e.billing_contact_external_id };
    const input = billingAddressContactInput(e);
    const countryId = resolveBexioCountryId('CH', config.countries);
    if (countryId) input.countryId = countryId;
    const ref = await provider.createContact(input);
    await repo.setRegistrationBillingContact(e.registration_id, ref.externalId);
    await repo.insertEvent({
      event_type: 'contact.linked',
      kids_enrolment_id: e.id,
      details: { provider: provider.name, billing_address: true },
    });
    return ref;
  }
  const profile = await repo.getProfile(e.parent_id);
  if (!profile?.email) throw new KidsNotBillableError(`kids enrolment ${e.id} has no billable profile`);
  const stored = await repo.findContactByUser(e.parent_id);
  if (stored) return { externalId: stored.external_id };
  let ref = await provider.findContactByEmail(profile.email);
  if (!ref) ref = await provider.createContact(billingContactInput(profile, config));
  await repo.upsertContact({
    user_id: e.parent_id,
    provider: provider.name,
    external_id: ref.externalId,
    email_snapshot: profile.email,
  });
  await repo.insertEvent({ event_type: 'contact.linked', kids_enrolment_id: e.id, details: { provider: provider.name } });
  return ref;
}

async function issueKidsDocument(
  deps: KidsInvoiceDeps,
  e: KidsEnrolmentBillingRow,
  opts: {
    kind: 'kids_invoice_issue' | 'kids_late_fee_issue';
    idempotencyKey: string;
    apiReference: string;
    eventType: string;
    build: (contact: ExternalContactRef, now: Date) => InvoiceInput;
    record: (documentId: string) => Promise<void>;
  },
): Promise<IssueInvoiceResult> {
  const { provider, repo } = deps;
  const now = deps.now?.() ?? new Date();
  const existingOp = await repo.findOperation(opts.idempotencyKey);
  try {
    const contact = await kidsContact(deps, e);
    let invoice = await provider.findInvoiceByApiReference(opts.apiReference);
    if (!invoice) {
      const draft = await provider.createInvoice(opts.build(contact, now));
      invoice = await provider.issueInvoice({ externalId: draft.externalId });
    }
    const document = await repo.insertKidsDocument({
      kids_enrolment_id: e.id,
      booking_id: null,
      camp_registration_id: null,
      membership_period_intent_id: null,
      provider: provider.name,
      external_id: invoice.externalId,
      document_nr: invoice.documentNr,
      api_reference: opts.apiReference,
      status: invoice.status === 'unknown' || invoice.status === 'draft' ? 'issued' : invoice.status,
      total: invoice.total,
      currency: 'CHF',
    });
    await opts.record(document.id!);
    await repo.upsertOperation({
      kind: opts.kind,
      idempotency_key: opts.idempotencyKey,
      kids_enrolment_id: e.id,
      billing_document_id: document.id ?? null,
      status: 'succeeded',
      attempts: (existingOp?.attempts ?? 0) + 1,
      next_retry_at: null,
      last_error: null,
    });
    await repo.insertEvent({
      event_type: opts.eventType,
      kids_enrolment_id: e.id,
      billing_document_id: document.id ?? null,
      details: { provider: provider.name, document_nr: invoice.documentNr, total: invoice.total },
    });
    log({ event: opts.eventType, enrolmentId: e.id, documentNr: invoice.documentNr });
    return { document, reused: false };
  } catch (err) {
    if (err instanceof ProviderAuthError || err instanceof ProviderUnavailableError) {
      const attempts = (existingOp?.attempts ?? 0) + 1;
      await repo.upsertOperation({
        kind: opts.kind,
        idempotency_key: opts.idempotencyKey,
        kids_enrolment_id: e.id,
        status: 'pending',
        attempts,
        next_retry_at: nextRetryAt(attempts, now),
        last_error: err.name,
      });
      log({ event: `${opts.kind}_enqueued`, enrolmentId: e.id, error: err.name, attempts });
    }
    throw err;
  }
}

/** Semester invoice for an enrolment with days assigned. Idempotent. */
export async function issueInvoiceForKidsEnrolment(
  deps: KidsInvoiceDeps,
  enrolmentId: string,
): Promise<KidsIssueResult> {
  const { repo, config } = deps;
  const apiReference = kidsInvoiceApiReference(enrolmentId);
  const e = await repo.getKidsEnrolment(enrolmentId);
  if (!e) throw new KidsNotBillableError(`kids enrolment ${enrolmentId} was not found`);

  const existing = await repo.findKidsDocument(apiReference);
  if (existing) {
    if (!e.invoice_document_id) await repo.markInvoiceIssued(enrolmentId, existing.id!);
    return { document: existing, reused: true, enrolment: e };
  }
  if (e.status !== 'waiting_payment' || e.sessions == null || e.total_amount == null) {
    throw new KidsNotBillableError(`kids enrolment ${enrolmentId} is not waiting for payment`);
  }
  const result = await issueKidsDocument(deps, e, {
    kind: 'kids_invoice_issue',
    idempotencyKey: `kids-enrolment:${enrolmentId}:invoice:v1`,
    apiReference,
    eventType: 'kids.invoice.issued',
    build: (contact, now) => kidsEnrolmentToInvoiceInput(e, contact, config, now),
    record: (documentId) => repo.markInvoiceIssued(enrolmentId, documentId),
  });
  return { ...result, enrolment: e };
}

/** Late-fee invoice, once, same contact as the semester invoice. */
export async function issueKidsLateFee(
  deps: KidsInvoiceDeps,
  enrolmentId: string,
): Promise<KidsIssueResult & { amount: number }> {
  const { repo, config } = deps;
  const apiReference = kidsLateFeeApiReference(enrolmentId);
  const e = await repo.getKidsEnrolment(enrolmentId);
  if (!e) throw new KidsNotBillableError(`kids enrolment ${enrolmentId} was not found`);
  const amount = kidsLateFeeAmount(e);

  const existing = await repo.findKidsDocument(apiReference);
  if (existing) {
    if (!e.late_fee_document_id) await repo.markLateFee(enrolmentId, existing.id!, Number(existing.total));
    return { document: existing, reused: true, enrolment: e, amount: Number(existing.total) };
  }
  if (e.status !== 'waiting_payment' || !e.invoice_document_id || amount <= 0) {
    throw new KidsNotBillableError(`kids enrolment ${enrolmentId} cannot get a late fee`);
  }
  const result = await issueKidsDocument(deps, e, {
    kind: 'kids_late_fee_issue',
    idempotencyKey: `kids-enrolment:${enrolmentId}:late-fee:v1`,
    apiReference,
    eventType: 'kids.late_fee.issued',
    build: (contact, now) => kidsLateFeeToInvoiceInput(e, contact, config, now),
    record: (documentId) => repo.markLateFee(enrolmentId, documentId, amount),
  });
  return { ...result, enrolment: e, amount };
}

const KIDS_DOC_SELECT =
  'id,kids_enrolment_id,provider,external_id,document_nr,api_reference,status,total,currency';

export function createPostgrestKidsInvoiceRepo(supabaseUrl: string, serviceRoleKey: string): KidsInvoiceRepo {
  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  };

  async function selectOne<T>(table: string, query: string): Promise<T | null> {
    const res = await fetch(`${supabaseUrl}/rest/v1/${table}?${query}`, { headers });
    if (!res.ok) throw new Error(`db select ${table} failed: ${res.status}`);
    const rows = (await res.json()) as T[];
    return rows[0] ?? null;
  }

  async function send(method: string, path: string, body: unknown, what: string): Promise<Response> {
    const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
      method,
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`db ${what} failed: ${res.status}`);
    return res;
  }

  const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

  return {
    getKidsEnrolment: async (id) => {
      const row = await selectOne<Record<string, unknown>>(
        'kids_enrolments',
        `id=eq.${id}&select=id,parent_id,registration_id,status,duration_minutes,days_per_week,start_week,sessions,` +
          'price_per_session,base_amount,sibling_pct,sibling_amount,manual_adjustment,manual_adjustment_reason,' +
          'total_amount,invoice_document_id,late_fee_document_id,' +
          'semester:kids_semesters(name),child:children(first_name,last_name),' +
          'registration:kids_registrations(language,guardian_name,email,phone,billing_address,billing_contact_external_id),' +
          'invoice:billing_documents!kids_enrolments_invoice_document_id_fkey(document_nr)',
      );
      if (!row) return null;
      const settings = await selectOne<{ late_fee_pct: string }>('kids_pricing_settings', 'id=is.true&select=late_fee_pct');
      const semester = one(row.semester as { name: string });
      const child = one(row.child as { first_name: string; last_name: string });
      const reg = one<Record<string, string | null>>(row.registration as Record<string, string | null>);
      const invoice = one(row.invoice as { document_nr: string | null });
      return {
        ...(row as unknown as KidsEnrolmentBillingRow),
        semester_name: semester?.name ?? '',
        child_first_name: child?.first_name ?? '',
        child_last_name: child?.last_name ?? '',
        language: reg?.language ?? 'EN',
        guardian_name: reg?.guardian_name ?? '',
        email: reg?.email ?? '',
        phone: reg?.phone ?? null,
        billing_address: reg?.billing_address ?? null,
        billing_contact_external_id: reg?.billing_contact_external_id ?? null,
        invoice_document_nr: invoice?.document_nr ?? null,
        late_fee_pct: settings?.late_fee_pct ?? '10',
      };
    },
    findKidsDocument: (apiReference) =>
      selectOne('billing_documents', `api_reference=eq.${encodeURIComponent(apiReference)}&kids_enrolment_id=not.is.null&select=${KIDS_DOC_SELECT}`),
    insertKidsDocument: async (row) => {
      await send('POST', 'billing_documents', row, 'insert billing_documents');
      const saved = await selectOne<BillingDocumentRow>(
        'billing_documents',
        `api_reference=eq.${encodeURIComponent(row.api_reference)}&kids_enrolment_id=not.is.null&select=${KIDS_DOC_SELECT}`,
      );
      return saved ?? row;
    },
    findOperation: (key) =>
      selectOne(
        'billing_operations',
        `idempotency_key=eq.${encodeURIComponent(key)}&select=kind,idempotency_key,kids_enrolment_id,billing_document_id,status,attempts,next_retry_at,last_error`,
      ),
    upsertOperation: async (row) => {
      const res = await fetch(`${supabaseUrl}/rest/v1/billing_operations?on_conflict=idempotency_key`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify(row),
      });
      if (!res.ok) throw new Error(`db upsert billing_operations failed: ${res.status}`);
    },
    getProfile: (userId) =>
      selectOne(
        'profiles',
        `id=eq.${userId}&select=id,full_name,first_name,last_name,email,phone,address,postal_code,city,country,country_code`,
      ),
    findContactByUser: (userId) =>
      selectOne('billing_contacts', `user_id=eq.${userId}&select=external_id,email_snapshot`),
    upsertContact: async (row) => {
      const res = await fetch(`${supabaseUrl}/rest/v1/billing_contacts?on_conflict=user_id`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify(row),
      });
      if (!res.ok) throw new Error(`db upsert billing_contacts failed: ${res.status}`);
    },
    setRegistrationBillingContact: async (registrationId, externalId) => {
      await send(
        'PATCH',
        `kids_registrations?id=eq.${registrationId}&billing_contact_external_id=is.null`,
        { billing_contact_external_id: externalId },
        'set kids billing contact',
      );
    },
    markInvoiceIssued: async (enrolmentId, documentId) => {
      await send('POST', 'rpc/kids_mark_invoice_issued', { p_enrolment_id: enrolmentId, p_document_id: documentId }, 'kids_mark_invoice_issued');
    },
    markLateFee: async (enrolmentId, documentId, amount) => {
      await send('POST', 'rpc/kids_mark_late_fee', { p_enrolment_id: enrolmentId, p_document_id: documentId, p_amount: amount }, 'kids_mark_late_fee');
    },
    insertEvent: async (event) => {
      await send('POST', 'billing_events', { details: {}, ...event }, 'insert billing_events');
    },
  };
}
