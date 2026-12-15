/**
 * AGC clothing billing (feature 017): invoice mapping, issue, email once, retry queue.
 * Run with: deno test --allow-env --allow-net=none
 */

import { assert, assertEquals, assertThrows } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  ProviderUnavailableError,
  type AccountingProvider,
  type ExternalInvoice,
  type InvoiceInput,
} from './accounting-provider.ts';
import {
  clothingApiReference,
  clothingArrivedEmail,
  clothingBillToInvoiceInput,
  ClothingNotBillableError,
  issueClothingInvoiceAndNotify,
  type ClothingBillingRepo,
  type ClothingBillRow,
  type ClothingDocumentRow,
} from './clothing-billing.ts';
import type { SendEmailInput } from './mailer.ts';

const CONFIG = {
  bexio_user_id: 1, currency_id: 1, bank_account_id: 2, payment_type_id: 3, sales_account_id: 9,
  tax_id_sales: 14, unit_id: 5, mwst_type: 0, mwst_is_net: false, payment_term_days: 30,
};
const BILL_ID = 'b0000000-0000-4000-8000-000000000001';
const CLIENT = 'c0000000-0000-4000-8000-000000000001';

function bill(overrides: Partial<ClothingBillRow> = {}): ClothingBillRow {
  return {
    id: BILL_ID,
    round_id: 'r0000000-0000-4000-8000-000000000001',
    round_name: 'December 2026',
    client_id: CLIENT,
    total: '238.00',
    language: 'ES',
    invoice_document_id: null,
    client_first_name: 'Maria',
    client_name: 'Maria Test',
    client_email: 'maria@example.invalid',
    lines: [
      {
        kind: 'pack', cut: 'women', recipient_name: 'Maria Test', unit_price: '129.00',
        items: [
          { slot: 'top', garment: 'tanktop', size: 'M' },
          { slot: 'hoodie', garment: 'hoodie', size: 'M' },
          { slot: 'bottom_long', garment: 'leggings', size: 'S' },
          { slot: 'bottom_short', garment: 'skirt', size: 'M' },
        ],
      },
      {
        kind: 'pack', cut: 'boys', recipient_name: 'Leo Test', unit_price: '109.00',
        items: [{ slot: 'top', garment: 'tshirt', size: '10' }],
      },
    ],
    ...overrides,
  };
}

function makeProvider(failWith?: Error) {
  const inputs: InvoiceInput[] = [];
  const existing = new Map<string, ExternalInvoice>();
  const p: AccountingProvider & { inputs: InvoiceInput[] } = {
    name: 'bexio',
    inputs,
    healthCheck: () => Promise.resolve({ ok: true, checkedAt: 'now' }),
    getConfigStatus: () => Promise.resolve({ complete: true, missing: [] }),
    findContactByEmail: () => Promise.resolve(null),
    createContact: () => Promise.resolve({ externalId: 'contact-1' }),
    updateContact: () => Promise.resolve(),
    findInvoiceByApiReference: (ref) => (failWith ? Promise.reject(failWith) : Promise.resolve(existing.get(ref) ?? null)),
    createInvoice: (input) => {
      inputs.push(input);
      const total = input.lines.reduce((a, l) => a + l.amount * l.unitPrice, 0);
      const inv: ExternalInvoice = { externalId: 'inv-1', documentNr: 'RE-1', status: 'issued', total, received: 0, remaining: total, hasQrPaymentPart: true };
      existing.set(input.apiReference, inv);
      return Promise.resolve({ ...inv, status: 'draft', documentNr: null });
    },
    issueInvoice: () => Promise.resolve([...existing.values()][0]),
    getInvoice: () => Promise.reject(new Error('unused')),
    getInvoicePdf: () => Promise.resolve({ bytes: new Uint8Array([1]), fileName: 'RE-1.pdf' }),
    sendInvoiceEmail: () => Promise.resolve(),
    cancelInvoice: () => Promise.resolve(),
  };
  return p;
}

function makeRepo(row: ClothingBillRow) {
  const state = {
    documents: [] as ClothingDocumentRow[],
    operations: new Map<string, Record<string, unknown>>(),
    events: [] as string[],
    sent: [] as string[],
    issuedMarks: 0,
  };
  const repo: ClothingBillingRepo = {
    getBill: () => Promise.resolve(row),
    findDocument: () => Promise.resolve(state.documents[0] ?? null),
    insertDocument: (doc) => {
      const saved = { ...doc, id: 'd0000000-0000-4000-8000-000000000001' };
      state.documents.push(saved);
      return Promise.resolve(saved);
    },
    markInvoiceIssued: (_billId, documentId) => {
      state.issuedMarks += 1;
      row.invoice_document_id = documentId;
      return Promise.resolve();
    },
    findOperation: (key) => Promise.resolve((state.operations.get(key) as { attempts: number; status: string }) ?? null),
    upsertOperation: (op) => { state.operations.set(String(op.idempotency_key), op); return Promise.resolve(); },
    insertEvent: (e) => { state.events.push(String(e.event_type)); return Promise.resolve(); },
    getProfile: () => Promise.resolve({ id: CLIENT, full_name: 'Maria Test', email: 'maria@example.invalid' } as never),
    findContactByUser: () => Promise.resolve(null),
    upsertContact: () => Promise.resolve(),
    emailAlreadySent: (_id, subject) => Promise.resolve(state.sent.includes(subject)),
    logEmail: (r) => { if (r.status === 'sent') state.sent.push(String(r.message_subject)); return Promise.resolve(); },
  };
  return { repo, state };
}

Deno.test('one invoice position per order line, adding up to the bill total', () => {
  const input = clothingBillToInvoiceInput(bill(), { externalId: 'c' }, CONFIG, new Date('2027-01-10T00:00:00Z'));
  assertEquals(input.apiReference, clothingApiReference(BILL_ID));
  assertEquals(input.title, 'Ropa AGC – December 2026');
  assertEquals(input.lines.length, 2);
  assertEquals(input.lines[0].unitPrice, 129);
  assert(input.lines[0].text.startsWith('Pack Mujer – Maria Test: Camiseta de tirantes M'));
  assert(input.lines[1].text.includes('Leo Test'));
  assertEquals(input.isValidTo, '2027-02-09');
});

Deno.test('a total that does not match the lines is refused', () => {
  assertThrows(() => clothingBillToInvoiceInput(bill({ total: '300.00' }), { externalId: 'c' }, CONFIG), ClothingNotBillableError);
});

Deno.test('unknown language falls back to German texts', () => {
  const email = clothingArrivedEmail(bill({ language: 'XX' }), 'RE-9');
  assertEquals(email.subject, 'Deine AGC Kleidung ist da – Rechnung RE-9');
  assert(email.html.includes('Maria'));
});

Deno.test('issues once, emails the PDF once, and a second run reuses both', async () => {
  const row = bill();
  const provider = makeProvider();
  const { repo, state } = makeRepo(row);
  const mails: SendEmailInput[] = [];
  const deps = {
    provider, repo, config: CONFIG,
    getPdf: () => Promise.resolve({ bytes: new Uint8Array([1]), fileName: 'RE-1.pdf' }),
    sendEmail: (m: SendEmailInput) => { mails.push(m); return Promise.resolve({ sent: true }); },
  };
  const first = await issueClothingInvoiceAndNotify(deps, BILL_ID);
  assertEquals(first.issued, true);
  assertEquals(first.document_nr, 'RE-1');
  assertEquals(first.emailed, true);
  assertEquals(mails.length, 1);
  assertEquals(mails[0].to, 'maria@example.invalid');
  assertEquals(mails[0].attachments?.length, 1);
  assert(state.events.includes('clothing.invoice.issued'));
  assertEquals(state.operations.get(`clothing-bill:${BILL_ID}:invoice:v1`)?.status, 'succeeded');

  const second = await issueClothingInvoiceAndNotify(deps, BILL_ID);
  assertEquals(second.issued, true);
  assertEquals(provider.inputs.length, 1);
  assertEquals(mails.length, 1);
});

Deno.test('Bexio unavailable leaves a pending operation to retry and reports pending', async () => {
  const row = bill();
  const { repo, state } = makeRepo(row);
  const outcome = await issueClothingInvoiceAndNotify({
    provider: makeProvider(new ProviderUnavailableError('down')), repo, config: CONFIG,
    getPdf: () => Promise.reject(new Error('unused')),
    sendEmail: () => Promise.resolve({ sent: true }),
  }, BILL_ID);
  assertEquals(outcome.issued, false);
  assertEquals(outcome.pending, true);
  const op = state.operations.get(`clothing-bill:${BILL_ID}:invoice:v1`);
  assertEquals(op?.status, 'pending');
  assertEquals(op?.kind, 'clothing_invoice_issue');
  assertEquals(op?.clothing_bill_id, BILL_ID);
});
