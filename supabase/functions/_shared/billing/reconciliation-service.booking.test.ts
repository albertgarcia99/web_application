/**
 * Feature 012 (T013): a booking's first invoice becoming paid calls
 * onBookingPaid once. Run with: deno test --allow-env --allow-net=none
 */

import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { runReconciliation, type ReconcileEventRow, type ReconcileRepo } from './reconciliation-service.ts';
import type { BillingDocumentRow, BillingRepo } from './financial-service.ts';
import type { AccountingProvider, ExternalInvoice } from './accounting-provider.ts';

const NOW = new Date('2026-12-10T08:00:00.000Z');
const BOOKING_ID = 'b0000000-0000-4000-8000-000000000012';

const CONFIG = {
  bexio_user_id: 1,
  currency_id: 1,
  bank_account_id: 2,
  payment_type_id: 3,
  sales_account_id: 9,
  tax_id_sales: 14,
  unit_id: 5,
  mwst_type: 0,
  mwst_is_net: false,
  payment_term_days: 30,
};

function invoice(overrides: Partial<ExternalInvoice> = {}): ExternalInvoice {
  return {
    externalId: 'inv-1',
    documentNr: 'RE-1',
    status: 'paid',
    total: 240,
    received: 240,
    remaining: 0,
    hasQrPaymentPart: true,
    ...overrides,
  };
}

function doc(overrides: Partial<BillingDocumentRow> = {}): BillingDocumentRow {
  return {
    id: 'd0000000-0000-4000-8000-000000000012',
    booking_id: BOOKING_ID,
    camp_registration_id: null,
    provider: 'bexio',
    external_id: 'inv-1',
    document_nr: 'RE-1',
    api_reference: `agc:booking:${BOOKING_ID}`,
    status: 'issued',
    total: 240,
    currency: 'CHF',
    ...overrides,
  };
}

function repo(documents: BillingDocumentRow[]): ReconcileRepo {
  const events: ReconcileEventRow[] = [];
  return {
    listOpenDocuments: async () => documents.filter((d) => d.status === 'issued' || d.status === 'partially_paid'),
    getDocument: async (id) => documents.find((d) => d.id === id) ?? null,
    updateDocument: async (id, patch) => {
      const row = documents.find((d) => d.id === id);
      if (row) Object.assign(row, patch);
    },
    getBooking: async () => null,
    confirmBookingIfPending: async () => true,
    confirmCampRegistrationIfPending: async () => false,
    hasEvent: async (eventType, bookingId) => events.some((e) => e.event_type === eventType && e.booking_id === bookingId),
    hasCampEvent: async () => false,
    insertEvent: async (event) => {
      events.push(event);
    },
    listDueOperations: async () => [],
    upsertOperation: async () => {},
    updateIntegration: async () => {},
  };
}

function provider(inv: ExternalInvoice): AccountingProvider {
  return {
    name: 'bexio',
    healthCheck: async () => ({ ok: true, checkedAt: NOW.toISOString() }),
    getConfigStatus: async () => ({ complete: true, missing: [] }),
    findContactByEmail: async () => null,
    createContact: async () => ({ externalId: 'c1' }),
    updateContact: async () => {},
    findInvoiceByApiReference: async () => inv,
    createInvoice: async () => inv,
    issueInvoice: async () => inv,
    getInvoice: async () => inv,
    getInvoicePdf: async () => ({ bytes: new Uint8Array(), fileName: 'x.pdf' }),
    sendInvoiceEmail: async () => {},
    cancelInvoice: async () => {},
  };
}

const billingRepo = {} as BillingRepo;

Deno.test('a first paid booking invoice calls onBookingPaid once, across two runs', async () => {
  const documents = [doc()];
  const calls: string[] = [];
  const deps = {
    provider: provider(invoice()),
    repo: repo(documents),
    billingRepo,
    config: CONFIG,
    now: () => NOW,
    onBookingPaid: async (bookingId: string) => {
      calls.push(bookingId);
    },
  };
  await runReconciliation(deps);
  await runReconciliation(deps);
  assertEquals(calls, [BOOKING_ID]);
});

Deno.test('a partially paid booking invoice does not call onBookingPaid', async () => {
  const calls: string[] = [];
  await runReconciliation({
    provider: provider(invoice({ status: 'partially_paid', received: 100, remaining: 140 })),
    repo: repo([doc()]),
    billingRepo,
    config: CONFIG,
    now: () => NOW,
    onBookingPaid: async (bookingId: string) => {
      calls.push(bookingId);
    },
  });
  assertEquals(calls, []);
});

Deno.test('a failing onBookingPaid does not fail the reconcile run', async () => {
  const result = await runReconciliation({
    provider: provider(invoice()),
    repo: repo([doc()]),
    billingRepo,
    config: CONFIG,
    now: () => NOW,
    onBookingPaid: async () => {
      throw new Error('rpc down');
    },
  });
  assertEquals(result.confirmed, 1);
});
