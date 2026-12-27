/**
 * Unit tests for issueInvoiceForKidsEnrolment / issueKidsLateFee (feature 013, T037).
 * Run with: deno test --allow-env --allow-net=none
 */

import { assert, assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  issueInvoiceForKidsEnrolment,
  issueKidsLateFee,
  KidsNotBillableError,
  type BillingDocumentRow,
  type BillingOperationRow,
  type KidsInvoiceRepo,
} from './financial-service.ts';
import {
  ProviderUnavailableError,
  type AccountingProvider,
  type ContactInput,
  type ExternalInvoice,
  type InvoiceInput,
} from './accounting-provider.ts';
import type { KidsEnrolmentBillingRow } from './kids-mapper.ts';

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

const E_ID = 'e0000000-0000-4000-8000-000000000001';
const PARENT = 'p0000000-0000-4000-8000-000000000001';

const ENROLMENT: KidsEnrolmentBillingRow = {
  id: E_ID,
  parent_id: PARENT,
  registration_id: 'r0000000-0000-4000-8000-000000000001',
  status: 'waiting_payment',
  semester_name: 'Spring 2027',
  child_first_name: 'Ana',
  child_last_name: 'Test',
  language: 'DE',
  duration_minutes: 60,
  days_per_week: 1,
  start_week: '2027-01-04',
  sessions: 20,
  price_per_session: '25.00',
  base_amount: '500.00',
  sibling_pct: '0',
  sibling_amount: '0',
  manual_adjustment: '0',
  manual_adjustment_reason: null,
  total_amount: '500.00',
  invoice_document_id: null,
  late_fee_document_id: null,
  late_fee_pct: '10.00',
  guardian_name: 'Maria Test',
  email: 'parent@example.invalid',
  billing_address: null,
  billing_contact_external_id: null,
};

interface Provider extends AccountingProvider {
  calls: string[];
  inputs: InvoiceInput[];
  contacts: ContactInput[];
  failWith?: Error;
}

function makeProvider(): Provider {
  const calls: string[] = [];
  const inputs: InvoiceInput[] = [];
  const contacts: ContactInput[] = [];
  const existing = new Map<string, ExternalInvoice>();
  let n = 0;
  const p: Provider = {
    name: 'bexio',
    calls,
    inputs,
    contacts,
    healthCheck: () => Promise.resolve({ ok: true, checkedAt: 'now' }),
    getConfigStatus: () => Promise.resolve({ complete: true, missing: [] }),
    findContactByEmail: () => { calls.push('findContactByEmail'); return Promise.resolve(null); },
    createContact: (input) => {
      calls.push('createContact');
      contacts.push(input);
      return Promise.resolve({ externalId: `contact-${contacts.length}` });
    },
    updateContact: () => Promise.resolve(),
    findInvoiceByApiReference: (ref) => {
      calls.push('findInvoiceByApiReference');
      if (p.failWith) return Promise.reject(p.failWith);
      return Promise.resolve(existing.get(ref) ?? null);
    },
    createInvoice: (input) => {
      calls.push('createInvoice');
      inputs.push(input);
      n += 1;
      const total = input.lines.reduce((a, l) => a + l.amount * l.unitPrice, 0);
      const inv: ExternalInvoice = {
        externalId: `inv-${n}`, documentNr: null, status: 'draft', total, received: 0, remaining: total, hasQrPaymentPart: true,
      };
      existing.set(input.apiReference, { ...inv, status: 'issued', documentNr: `RE-${n}` });
      return Promise.resolve(inv);
    },
    issueInvoice: (ref) => {
      calls.push('issueInvoice');
      const inv = [...existing.values()].find((i) => i.externalId === ref.externalId)!;
      return Promise.resolve(inv);
    },
    getInvoice: () => Promise.reject(new Error('unused')),
    getInvoicePdf: () => Promise.resolve({ bytes: new Uint8Array(), fileName: 'x.pdf' }),
    sendInvoiceEmail: () => Promise.resolve(),
    cancelInvoice: () => Promise.resolve(),
  };
  return p;
}

interface Repo extends KidsInvoiceRepo {
  enrolment: KidsEnrolmentBillingRow;
  documents: BillingDocumentRow[];
  operations: Map<string, BillingOperationRow>;
  events: string[];
  storedContact: string | null;
  registrationContact: string | null;
}

function makeRepo(enrolment: Partial<KidsEnrolmentBillingRow> = {}): Repo {
  const r: Repo = {
    enrolment: { ...ENROLMENT, ...enrolment },
    documents: [],
    operations: new Map(),
    events: [],
    storedContact: null,
    registrationContact: null,
    getKidsEnrolment: (id) => Promise.resolve(id === E_ID ? { ...r.enrolment } : null),
    findKidsDocument: (ref) => Promise.resolve(r.documents.find((d) => d.api_reference === ref) ?? null),
    insertKidsDocument: (row) => {
      const saved = { ...row, id: `doc-${r.documents.length + 1}` };
      r.documents.push(saved);
      return Promise.resolve(saved);
    },
    findOperation: (key) => Promise.resolve(r.operations.get(key) ?? null),
    upsertOperation: (row) => { r.operations.set(row.idempotency_key, row); return Promise.resolve(); },
    getProfile: (id) => Promise.resolve(id === PARENT ? { id, full_name: 'Maria Test', email: 'parent@example.invalid' } : null),
    findContactByUser: () => Promise.resolve(r.storedContact ? { external_id: r.storedContact, email_snapshot: 'x' } : null),
    upsertContact: (row) => { r.storedContact = row.external_id; return Promise.resolve(); },
    setRegistrationBillingContact: (_reg, ext) => {
      r.registrationContact = ext;
      r.enrolment.billing_contact_external_id = ext;
      return Promise.resolve();
    },
    markInvoiceIssued: (_id, doc) => {
      r.enrolment.invoice_document_id = doc;
      r.enrolment.invoice_document_nr = r.documents.find((d) => d.id === doc)?.document_nr ?? null;
      r.events.push('mark_invoice');
      return Promise.resolve();
    },
    markLateFee: (_id, doc, amount) => {
      r.enrolment.late_fee_document_id = doc;
      r.events.push(`mark_fee:${amount}`);
      return Promise.resolve();
    },
    insertEvent: (e) => { r.events.push(e.event_type); return Promise.resolve(); },
  };
  return r;
}

Deno.test('semester invoice: issued once, recorded, texts in the registration language', async () => {
  const provider = makeProvider();
  const repo = makeRepo();
  const deps = { provider, repo, config: CONFIG, now: () => new Date('2027-01-10T08:00:00Z') };

  const first = await issueInvoiceForKidsEnrolment(deps, E_ID);
  assertEquals(first.reused, false);
  assertEquals(first.document.api_reference, `agc:kids-enrolment:${E_ID}`);
  assertEquals(first.document.kids_enrolment_id, E_ID);
  assertEquals(first.document.status, 'issued');
  assertEquals(repo.enrolment.invoice_document_id, 'doc-1');
  assertEquals(repo.operations.get(`kids-enrolment:${E_ID}:invoice:v1`)?.status, 'succeeded');
  assert(repo.events.includes('kids.invoice.issued'));
  assertEquals(provider.inputs[0].title, 'Kids Academy Spring 2027 — Ana Test');
  assert(!provider.inputs[0].lines[0].text.includes('sessions'), 'German text expected');

  const again = await issueInvoiceForKidsEnrolment(deps, E_ID);
  assertEquals(again.reused, true);
  assertEquals(provider.calls.filter((c) => c === 'createInvoice').length, 1);
  assertEquals(repo.documents.length, 1);
});

Deno.test('semester invoice: parent usual contact is created once and stored', async () => {
  const provider = makeProvider();
  const repo = makeRepo();
  await issueInvoiceForKidsEnrolment({ provider, repo, config: CONFIG }, E_ID);
  assertEquals(repo.storedContact, 'contact-1');
  assertEquals(provider.inputs[0].contact.externalId, 'contact-1');
  assertEquals(repo.registrationContact, null);
});

Deno.test('semester invoice: a different billing address gets its own contact, once', async () => {
  const provider = makeProvider();
  const repo = makeRepo({ billing_address: 'Bahnhofstrasse 5, 5610 Wohlen' });
  repo.storedContact = 'parent-contact';
  await issueInvoiceForKidsEnrolment({ provider, repo, config: CONFIG }, E_ID);
  assertEquals(provider.contacts.length, 1);
  assertEquals(provider.contacts[0].postcode, '5610');
  assertEquals(repo.registrationContact, 'contact-1');
  assertEquals(provider.inputs[0].contact.externalId, 'contact-1');
  assertEquals(repo.storedContact, 'parent-contact', 'parent main contact untouched');

  await issueKidsLateFee({ provider, repo, config: CONFIG }, E_ID);
  assertEquals(provider.contacts.length, 1, 'late fee reuses the billing-address contact');
  assertEquals(provider.inputs[1].contact.externalId, 'contact-1');
});

Deno.test('semester invoice: refuses enrolments without days assigned', async () => {
  const repo = makeRepo({ status: 'waiting_group', sessions: null, total_amount: null });
  await assertRejects(() => issueInvoiceForKidsEnrolment({ provider: makeProvider(), repo, config: CONFIG }, E_ID), KidsNotBillableError);
});

Deno.test('semester invoice: Bexio down → pending operation, no document; retry issues it', async () => {
  const provider = makeProvider();
  provider.failWith = new ProviderUnavailableError('down');
  const repo = makeRepo();
  repo.storedContact = 'contact-9';
  const now = new Date('2027-01-10T08:00:00Z');
  await assertRejects(() => issueInvoiceForKidsEnrolment({ provider, repo, config: CONFIG, now: () => now }, E_ID), ProviderUnavailableError);
  const op = repo.operations.get(`kids-enrolment:${E_ID}:invoice:v1`)!;
  assertEquals(op.status, 'pending');
  assertEquals(op.kind, 'kids_invoice_issue');
  assertEquals(op.kids_enrolment_id, E_ID);
  assertEquals(repo.documents.length, 0);

  provider.failWith = undefined;
  const retried = await issueInvoiceForKidsEnrolment({ provider, repo, config: CONFIG }, E_ID);
  assertEquals(retried.reused, false);
  assertEquals(repo.operations.get(`kids-enrolment:${E_ID}:invoice:v1`)?.attempts, 2);
});

Deno.test('late fee: fixed CHF 20 reminder fee, once, refers to the semester invoice number', async () => {
  const provider = makeProvider();
  const repo = makeRepo();
  const deps = { provider, repo, config: CONFIG };
  await assertRejects(() => issueKidsLateFee(deps, E_ID), KidsNotBillableError, 'cannot get a late fee');
  await issueInvoiceForKidsEnrolment(deps, E_ID);
  const fee = await issueKidsLateFee(deps, E_ID);
  assertEquals(fee.amount, 20);
  assertEquals(fee.document.api_reference, `agc:kids-enrolment:${E_ID}:late-fee`);
  assertEquals(provider.inputs[1].lines.length, 1);
  assert(provider.inputs[1].lines[0].text.includes('RE-1'));
  assert(repo.events.includes('mark_fee:20'));
  assertEquals(repo.operations.get(`kids-enrolment:${E_ID}:late-fee:v1`)?.kind, 'kids_late_fee_issue');
  const again = await issueKidsLateFee(deps, E_ID);
  assertEquals(again.reused, true);
  assertEquals(provider.calls.filter((c) => c === 'createInvoice').length, 2);
});
