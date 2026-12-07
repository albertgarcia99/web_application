/**
 * Kids documents in bexio-reconcile (feature 013, T038).
 * Run with: deno test --allow-env --allow-net=none
 */

import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import type { AccountingProvider, ExternalInvoice } from './accounting-provider.ts';
import type { BillingDocumentRow, BillingOperationRow, BillingRepo } from './financial-service.ts';
import { runReconciliation, type ReconcileEventRow, type ReconcileRepo } from './reconciliation-service.ts';

const NOW = new Date('2027-02-01T07:00:00.000Z');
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

function doc(id: string, apiReference: string): BillingDocumentRow {
  return {
    id,
    booking_id: null,
    camp_registration_id: null,
    membership_period_intent_id: null,
    kids_enrolment_id: 'enrolment-1',
    provider: 'bexio',
    external_id: `ext-${id}`,
    document_nr: `RE-${id}`,
    api_reference: apiReference,
    status: 'issued',
    total: 500,
    currency: 'CHF',
  };
}

function invoice(status: ExternalInvoice['status'], received = 0): ExternalInvoice {
  return { externalId: 'x', documentNr: 'RE-1', status, total: 500, received, remaining: 500 - received, hasQrPaymentPart: true };
}

function setup(docs: BillingDocumentRow[], statusByExternal: Record<string, ExternalInvoice['status']>, ops: BillingOperationRow[] = []) {
  const events: ReconcileEventRow[] = [];
  const updates: Array<{ id: string; status?: string }> = [];
  const upserts: BillingOperationRow[] = [];
  const activations: string[] = [];
  let active = false;
  const repo: ReconcileRepo = {
    listOpenDocuments: async () => docs,
    getDocument: async () => null,
    updateDocument: async (id, patch) => { updates.push({ id, status: patch.status }); },
    getBooking: async () => null,
    confirmBookingIfPending: async () => false,
    confirmCampRegistrationIfPending: async () => false,
    hasEvent: async () => false,
    hasCampEvent: async () => false,
    insertEvent: async (e) => { events.push(e); },
    listDueOperations: async () => ops,
    upsertOperation: async (row) => { upserts.push(row); },
    updateIntegration: async () => {},
  };
  const provider = {
    getInvoice: async (ref: { externalId: string }) => {
      const s = statusByExternal[ref.externalId] ?? 'issued';
      return invoice(s, s === 'paid' ? 500 : s === 'partially_paid' ? 100 : 0);
    },
  } as unknown as AccountingProvider;
  // Mirrors activate_kids_enrolment: only the semester invoice, only once.
  const activateKidsEnrolment = async (documentId: string) => {
    activations.push(documentId);
    if (documentId !== 'inv' || active) return false;
    active = true;
    return true;
  };
  return { repo, provider, events, updates, upserts, activations, activateKidsEnrolment };
}

Deno.test('paid semester invoice activates once and logs kids.payment.reconciled', async () => {
  const s = setup([doc('inv', 'agc:kids-enrolment:enrolment-1')], { 'ext-inv': 'paid' });
  const deps = { provider: s.provider, repo: s.repo, billingRepo: {} as BillingRepo, config: CONFIG, now: () => NOW, activateKidsEnrolment: s.activateKidsEnrolment };
  const first = await runReconciliation(deps);
  assertEquals(first.confirmed, 1);
  assertEquals(s.updates[0], { id: 'inv', status: 'paid' });
  assertEquals(s.events.filter((e) => e.event_type === 'kids.payment.reconciled').length, 1);
  assertEquals(s.events.find((e) => e.event_type === 'kids.payment.reconciled')?.kids_enrolment_id, 'enrolment-1');

  const second = await runReconciliation(deps);
  assertEquals(second.confirmed, 0);
  assertEquals(s.events.filter((e) => e.event_type === 'kids.payment.reconciled').length, 1);
});

Deno.test('partial or cancelled semester invoice never activates', async () => {
  const s = setup(
    [doc('inv', 'agc:kids-enrolment:enrolment-1')],
    { 'ext-inv': 'partially_paid' },
  );
  const deps = { provider: s.provider, repo: s.repo, billingRepo: {} as BillingRepo, config: CONFIG, now: () => NOW, activateKidsEnrolment: s.activateKidsEnrolment };
  await runReconciliation(deps);
  assertEquals(s.activations.length, 0);
  assertEquals(s.updates[0].status, 'partially_paid');

  const c = setup([doc('inv', 'agc:kids-enrolment:enrolment-1')], { 'ext-inv': 'cancelled' });
  const result = await runReconciliation({ ...deps, provider: c.provider, repo: c.repo, activateKidsEnrolment: c.activateKidsEnrolment });
  assertEquals(c.activations.length, 0);
  assertEquals(result.discrepancies, 1);
  assertEquals(c.events.find((e) => e.event_type === 'reconciliation.discrepancy')?.kids_enrolment_id, 'enrolment-1');
});

Deno.test('a paid late-fee invoice does not activate', async () => {
  const s = setup([doc('fee', 'agc:kids-enrolment:enrolment-1:late-fee')], { 'ext-fee': 'paid' });
  const result = await runReconciliation({
    provider: s.provider, repo: s.repo, billingRepo: {} as BillingRepo, config: CONFIG, now: () => NOW,
    activateKidsEnrolment: s.activateKidsEnrolment,
  });
  assertEquals(result.confirmed, 0);
  assertEquals(s.updates[0].status, 'paid');
  assertEquals(s.events.filter((e) => e.event_type === 'kids.payment.reconciled').length, 0);
});

Deno.test('pending Kids operations: retried when wired, left pending otherwise', async () => {
  const op: BillingOperationRow = {
    kind: 'kids_invoice_issue',
    idempotency_key: 'kids-enrolment:enrolment-1:invoice:v1',
    kids_enrolment_id: 'enrolment-1',
    status: 'pending',
    attempts: 1,
  };
  const unwired = setup([], {}, [op]);
  await runReconciliation({ provider: unwired.provider, repo: unwired.repo, billingRepo: {} as BillingRepo, config: CONFIG, now: () => NOW });
  assertEquals(unwired.upserts.length, 0, 'not marked failed');

  const retried: string[] = [];
  const wired = setup([], {}, [op]);
  const result = await runReconciliation({
    provider: wired.provider, repo: wired.repo, billingRepo: {} as BillingRepo, config: CONFIG, now: () => NOW,
    retryKidsOperation: async (o) => { retried.push(o.kids_enrolment_id!); },
  });
  assertEquals(retried, ['enrolment-1']);
  assertEquals(result.retried, 1);
  assertEquals(wired.upserts[0].status, 'succeeded');
});
