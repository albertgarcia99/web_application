/**
 * Trip documents in bexio-reconcile (feature 019).
 * Run with: deno test --allow-env --allow-net=none
 */

import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import type { AccountingProvider, ExternalInvoice } from './accounting-provider.ts';
import type { BillingRepo } from './financial-service.ts';
import { runReconciliation, type ReconcileEventRow, type ReconcileRepo } from './reconciliation-service.ts';

async function reconcile(status: ExternalInvoice['status'], received: number, previous = 'issued') {
  const events: ReconcileEventRow[] = [];
  const updates: unknown[] = [];
  const recorded: unknown[] = [];
  const repo = {
    listOpenDocuments: async () => [{
      id: 'doc', trip_registration_id: 'reg', provider: 'bexio', external_id: '9', document_nr: 'RE-9',
      api_reference: 'agc:trip-registration:reg:v1', status: previous, total: 980, currency: 'CHF',
    }],
    updateDocument: async (_id: string, patch: { status?: string }) => { updates.push(patch.status); },
    insertEvent: async (e: ReconcileEventRow) => { if (e.trip_registration_id) events.push(e); },
    listDueOperations: async () => [],
    updateIntegration: async () => {},
  } as unknown as ReconcileRepo;
  const provider = {
    getInvoice: async () => ({ externalId: '9', documentNr: 'RE-9', status, total: 980, received, remaining: 980 - received, hasQrPaymentPart: true }),
  } as unknown as AccountingProvider;
  const result = await runReconciliation({
    provider, repo, billingRepo: {} as BillingRepo, config: {} as never,
    recordTripReceived: async (...args) => { recorded.push(args); },
  });
  return { result, events, updates, recorded };
}

Deno.test('a paid trip invoice is recorded and never treated as a booking', async () => {
  const r = await reconcile('paid', 980);
  assertEquals(r.updates, ['paid']);
  assertEquals(r.recorded, [['doc', 980, 'paid']]);
  assertEquals(r.result.confirmed, 1);
  assertEquals(r.events.map((e) => [e.event_type, e.trip_registration_id]), [['trip.payment.reconciled', 'reg']]);
});

Deno.test('a part payment is passed on so that a refund can be recorded', async () => {
  const r = await reconcile('partially_paid', 490);
  assertEquals(r.recorded, [['doc', 490, 'partially_paid']]);
  assertEquals(r.result.confirmed, 0);
});

Deno.test('an open invoice changes nothing; one cancelled by hand is a discrepancy', async () => {
  const open = await reconcile('issued', 0);
  assertEquals([open.recorded.length, open.events.length], [0, 0]);
  const cancelled = await reconcile('cancelled', 0);
  assertEquals(cancelled.result.discrepancies, 1);
  assertEquals(cancelled.events[0].details.kind, 'invoice_cancelled');
});
