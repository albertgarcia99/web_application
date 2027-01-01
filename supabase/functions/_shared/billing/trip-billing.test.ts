/**
 * Trip billing (feature 019). In-memory Bexio and database.
 * Run with: deno test --allow-env --allow-net=none
 */

import { assertEquals, assertThrows } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  ProviderClientError,
  ProviderUnavailableError,
  type AccountingProvider,
  type ExternalInvoice,
  type InvoiceInput,
} from './accounting-provider.ts';
import {
  runTripWork,
  tripDueDate,
  tripInvoiceInput,
  type TripAction,
  type TripBillingDeps,
  type TripInvoiceData,
} from './trip-billing.ts';

const base: TripInvoiceData = {
  id: 'reg', client_id: 'client', language: 'ES', active: true, unit_price: '490.00', total_amount: '980.00', invoice_version: 1,
  due_date: null, trip_name: 'La Ràpita – April 2027', arrival_date: '2027-04-20', departure_date: '2027-04-24',
  participants: ['Ana A', 'Pau B'], invoice: null, fee: null,
};
const doc = (id = 'doc-1', externalId = '1') => ({ id, external_id: externalId, document_nr: `RE-${externalId}`, status: 'issued' });

function setup(data: Partial<TripInvoiceData>, opts: { received?: number; status?: ExternalInvoice['status']; down?: boolean; draftLeft?: boolean } = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const bexio = new Map<string, ExternalInvoice & { input?: InvoiceInput }>();
  let next = 100;
  for (const d of [data.invoice, data.fee]) {
    if (d) {
      const received = opts.received ?? 0;
      bexio.set(d.external_id, {
        externalId: d.external_id, documentNr: d.document_nr, total: 980, received, remaining: 980 - received, hasQrPaymentPart: true,
        status: opts.status ?? (received >= 980 ? 'paid' : received > 0 ? 'partially_paid' : 'issued'),
      });
    }
  }
  const down = () => { if (opts.down) throw new ProviderUnavailableError('down'); };
  const provider = {
    name: 'bexio',
    findContactByEmail: async () => { down(); return null; },
    createContact: async () => ({ externalId: 'c1' }),
    findInvoiceByApiReference: async (ref: string) => { down(); return [...bexio.values()].find((i) => i.input?.apiReference === ref) ?? null; },
    createInvoice: async (input: InvoiceInput) => {
      const externalId = String(next++);
      const total = input.lines.reduce((s, l) => s + l.amount * l.unitPrice, 0);
      const inv = { externalId, documentNr: `RE-${externalId}`, status: 'draft' as const, total, received: 0, remaining: total, hasQrPaymentPart: true, input };
      bexio.set(externalId, inv);
      return inv;
    },
    issueInvoice: async ({ externalId }: { externalId: string }) => {
      if (opts.draftLeft) { opts.draftLeft = false; throw new ProviderUnavailableError('timeout'); }
      const inv = { ...bexio.get(externalId)!, status: 'issued' as const };
      bexio.set(externalId, inv);
      return inv;
    },
    getInvoice: async ({ externalId }: { externalId: string }) => { down(); return bexio.get(externalId)!; },
    cancelInvoice: async ({ externalId }: { externalId: string }) => {
      const inv = bexio.get(externalId)!;
      if (inv.received > 0) throw new ProviderClientError('paid', 409);
      bexio.set(externalId, { ...inv, status: 'cancelled' });
    },
  } as unknown as AccountingProvider;
  const deps: TripBillingDeps = {
    provider, config: {} as never, now: () => new Date('2027-01-10T10:00:00Z'),
    db: {
      select: (async (table: string) => table === 'profiles'
        ? [{ id: 'client', full_name: 'Ana A', email: 'ana@example.test', country_code: 'CH' }] : []) as never,
      insert: (async () => []) as never,
      rpc: (async (fn: string, args: Record<string, unknown>) => {
        if (fn === 'trip_invoice_data') return { ...base, ...data };
        calls.push({ fn, args });
        return fn === 'trip_record_document' ? 'new-doc' : null;
      }) as never,
    },
  };
  const run = (action: TripAction) => runTripWork(deps, 'reg', action);
  return { run, calls, bexio, open: () => [...bexio.values()].filter((i) => i.status !== 'cancelled') };
}

Deno.test('due date: 30 days, or 7 days before arrival, never before the issue date', () => {
  assertEquals(tripDueDate('2027-01-20', '2027-04-20'), '2027-02-19');
  assertEquals(tripDueDate('2027-03-23', '2027-04-20'), '2027-04-13');
  assertEquals(tripDueDate('2027-04-15', '2027-04-20'), '2027-04-15');
});

Deno.test('one line per person; a total that does not match is refused', () => {
  const input = tripInvoiceInput(base, { externalId: 'c' }, '2027-01-10');
  assertEquals(input.lines.map((l) => l.unitPrice), [490, 490]);
  assertEquals([input.apiReference, input.isValidTo], ['agc:trip-registration:reg:v1', '2027-02-09']);
  assertThrows(() => tripInvoiceInput({ ...base, total_amount: 490 }, { externalId: 'c' }, '2027-01-10'));
});

Deno.test('issue: one invoice, also when it runs twice', async () => {
  const s = setup({});
  await s.run('issue');
  await s.run('issue');
  assertEquals(s.open().length, 1);
  assertEquals(s.calls.map((c) => c.fn), ['trip_record_document', 'trip_record_document']);
  assertEquals([s.calls[0].args.p_total, s.calls[0].args.p_due_date, s.calls[0].args.p_status], [980, '2027-02-09', 'issued']);
});

Deno.test('issue: a draft left by a failure is issued, not duplicated', async () => {
  const s = setup({}, { draftLeft: true });
  assertEquals(await s.run('issue'), false);
  assertEquals(s.calls[0].args.p_outcome, 'retry');
  assertEquals(await s.run('issue'), true);
  assertEquals(s.open().map((i) => i.status), ['issued']);
});

Deno.test('Bexio down: tried again later, and the caller stops', async () => {
  const s = setup({}, { down: true });
  assertEquals(await s.run('issue'), false);
  assertEquals(s.calls, [{ fn: 'trip_finish_work', args: { p_registration_id: 'reg', p_outcome: 'retry', p_error: 'ProviderUnavailableError' } }]);
});

Deno.test('replace: unpaid is cancelled and v2 is the only valid invoice', async () => {
  const s = setup({ invoice: doc(), total_amount: 490, participants: ['Ana A'] });
  await s.run('replace');
  assertEquals(s.calls.map((c) => c.fn), ['trip_invoice_replaced']);
  assertEquals(s.open().length, 0);
  const v2 = setup({ invoice_version: 2, total_amount: 490, participants: ['Ana A'] });
  await v2.run('issue');
  assertEquals(v2.calls[0].args.p_api_reference, 'agc:trip-registration:reg:v2');
});

Deno.test('replace: a paid invoice stays; a partly paid one is for the Admin', async () => {
  const paid = setup({ invoice: doc() }, { received: 980 });
  await paid.run('replace');
  assertEquals(paid.calls.map((c) => c.fn), ['trip_record_received', 'trip_finish_work']);
  assertEquals([paid.calls[1].args.p_outcome, paid.calls[1].args.p_error], ['manual', null]);
  const part = setup({ invoice: doc() }, { received: 100 });
  await part.run('replace');
  assertEquals([part.calls[1].args.p_outcome, part.calls[1].args.p_error], ['manual', 'partly_paid']);
  assertEquals(part.open().length, 1);
});

Deno.test('fee: CHF 20 when Bexio still shows it unpaid, nothing when it was just paid', async () => {
  const unpaid = setup({ invoice: doc() });
  await unpaid.run('fee');
  const recorded = unpaid.calls.find((c) => c.fn === 'trip_record_document')!;
  assertEquals([recorded.args.p_kind, recorded.args.p_total, recorded.args.p_api_reference], ['fee', 20, 'agc:trip-registration:reg:fee']);
  const paid = setup({ invoice: doc() }, { received: 980 });
  await paid.run('fee');
  assertEquals(paid.bexio.size, 1);
  assertEquals(paid.calls.map((c) => c.fn), ['trip_record_received', 'trip_finish_work']);
});

Deno.test('settle: unpaid invoice and fee are cancelled', async () => {
  const s = setup({ active: false, invoice: doc(), fee: doc('doc-2', '2') });
  await s.run('settle');
  assertEquals(s.open().length, 0);
  assertEquals(s.calls.filter((c) => c.fn === 'trip_record_received').map((c) => c.args.p_status), ['cancelled', 'cancelled']);
  assertEquals(s.calls.at(-1)!.args.p_outcome, 'settled');
});

Deno.test('settle: paid and partly paid become refunds and are not cancelled', async () => {
  const paid = setup({ active: false, invoice: doc() }, { received: 980 });
  await paid.run('settle');
  assertEquals([paid.calls[0].args.p_received, paid.calls.at(-1)!.args.p_error], [980, null]);
  const part = setup({ active: false, invoice: doc() }, { received: 100 });
  await part.run('settle');
  assertEquals([part.calls[0].args.p_received, part.calls.at(-1)!.args.p_error], [100, 'partly_paid']);
});

Deno.test('settle: an invoice that exists only in Bexio is found and cancelled', async () => {
  const s = setup({ active: false });
  s.bexio.set('55', { externalId: '55', documentNr: 'RE-55', status: 'issued', total: 980, received: 0, remaining: 980, hasQrPaymentPart: true,
    input: { apiReference: 'agc:trip-registration:reg:v1' } as InvoiceInput });
  await s.run('settle');
  assertEquals(s.open().length, 0);
  assertEquals(s.calls.at(-1)!.args.p_outcome, 'settled');
});

Deno.test('a cancelled registration is never invoiced', async () => {
  const s = setup({ active: false });
  await s.run('issue');
  assertEquals(s.bexio.size, 0);
});
