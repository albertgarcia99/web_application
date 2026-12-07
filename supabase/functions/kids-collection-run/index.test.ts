/**
 * kids-collection-run (feature 013, T041). Run with: deno test --allow-env --allow-net=none
 * The due rules are modelled after kids_collection_due() (checked in tests/sql/0030).
 */

import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import type { KidsEnrolmentBillingRow } from '../_shared/billing/kids-mapper.ts';
import type { SendEmailInput } from '../_shared/billing/mailer.ts';
import { fakeDb } from '../_shared/kids/fake-db.ts';
import type { KidsNotifierDeps } from '../_shared/kids/invoice-notifier.ts';
import { createKidsCollectionHandler } from './handler.ts';

const DAY = 86_400_000;
const ISSUED = new Date('2027-01-11T09:00:00Z');
const E_ID = 'e0000000-0000-4000-8000-000000000001';

function enrolment(): KidsEnrolmentBillingRow {
  return {
    id: E_ID,
    parent_id: 'p1',
    registration_id: 'r1',
    status: 'waiting_payment',
    semester_name: 'Spring 2027',
    child_first_name: 'Ana',
    child_last_name: 'Test',
    language: 'EN',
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
    invoice_document_id: 'doc-inv',
    invoice_document_nr: 'RE-1',
    late_fee_document_id: null,
    late_fee_pct: '10',
    guardian_name: 'Maria Test',
    email: 'parent@example.invalid',
    billing_address: null,
    billing_contact_external_id: null,
  };
}

function setup(opts: { failEmails?: number; state?: Partial<KidsEnrolmentBillingRow>; registrations?: Record<string, unknown>[] } = {}) {
  const e = { ...enrolment(), ...opts.state } as KidsEnrolmentBillingRow & { reminder_sent_at?: string | null; invoice_paid?: boolean };
  let now = ISSUED;
  let failEmails = opts.failEmails ?? 0;
  const sent: SendEmailInput[] = [];
  const delivered: string[] = [];
  const counters = { invoices: 0, fees: 0, activations: 0 };
  const db = fakeDb({
    tables: { kids_registrations: opts.registrations ?? [], kids_enrolment_groups: [], notifications_log: [] },
    rpc: {
      kids_collection_due: (args) => {
        const age = Math.floor((Date.parse(String(args.p_now)) - ISSUED.getTime()) / DAY);
        if (e.status !== 'waiting_payment') return [];
        if (!e.invoice_document_id) return [{ enrolment_id: E_ID, action: 'invoice' }];
        if (e.invoice_paid) return [{ enrolment_id: E_ID, action: 'activate' }];
        if (!e.late_fee_document_id && age >= 30) return [{ enrolment_id: E_ID, action: 'late_fee' }];
        if (!e.reminder_sent_at && !e.late_fee_document_id && age >= 20) return [{ enrolment_id: E_ID, action: 'reminder' }];
        return [];
      },
      kids_claim_reminder: () => {
        if (e.reminder_sent_at || e.status !== 'waiting_payment') return false;
        e.reminder_sent_at = now.toISOString();
        return true;
      },
      kids_release_reminder: () => { e.reminder_sent_at = null; return null; },
      activate_kids_enrolment: (args) => {
        if (args.p_document_id !== 'doc-inv' || e.status !== 'waiting_payment') return { activated: false };
        e.status = 'active';
        counters.activations += 1;
        return { activated: true };
      },
    },
  });
  const notifier: KidsNotifierDeps = {
    db,
    issueInvoice: async () => {
      counters.invoices += 1;
      e.invoice_document_id = 'doc-inv';
      return { document: { id: 'doc-inv', provider: 'bexio', external_id: 'x-inv', document_nr: 'RE-1', api_reference: 'a', status: 'issued', total: 500, currency: 'CHF' }, reused: false, enrolment: { ...e } };
    },
    issueLateFee: async () => {
      counters.fees += 1;
      e.late_fee_document_id = 'doc-fee';
      return { document: { id: 'doc-fee', provider: 'bexio', external_id: 'x-fee', document_nr: 'RE-2', api_reference: 'b', status: 'issued', total: 50, currency: 'CHF' }, reused: false, enrolment: { ...e }, amount: 50 };
    },
    getPdf: async (id) => ({ bytes: new Uint8Array([1]), fileName: `${id}.pdf` }),
    sendEmail: async (input) => {
      if (failEmails > 0) { failEmails -= 1; return { sent: false, error: 'down' }; }
      sent.push(input);
      return { sent: true };
    },
  };
  const handler = createKidsCollectionHandler({
    authorize: async (s) => s === 'right',
    db,
    now: () => now,
    deliverRegistration: async (id) => { delivered.push(id); },
    notifier: async () => notifier,
    loadEnrolment: async () => ({ ...e }),
  });
  const run = async (day: number) => {
    now = new Date(ISSUED.getTime() + day * DAY);
    const res = await handler(new Request('http://local/fn', { method: 'POST', headers: { 'x-scheduler-secret': 'right' } }));
    return await res.json();
  };
  return { e, sent, delivered, counters, run, handler };
}

Deno.test('unauthorized without the scheduler secret', async () => {
  const { handler, sent } = setup();
  const res = await handler(new Request('http://local/fn', { method: 'POST', headers: { 'x-scheduler-secret': 'wrong' } }));
  assertEquals(res.status, 401);
  assertEquals(sent.length, 0);
});

Deno.test('day 19 nothing, day 20 one reminder, re-run nothing, day 30 one fee, re-run nothing', async () => {
  const s = setup();
  assertEquals((await s.run(19)).reminders, 0);
  assertEquals(s.sent.length, 0);

  assertEquals((await s.run(20)).reminders, 1);
  assertEquals(s.sent.length, 1);
  assertEquals(s.sent[0].subject, 'Reminder: invoice RE-1');
  assertEquals(s.sent[0].to, 'parent@example.invalid');

  assertEquals((await s.run(20)).reminders, 0);
  assertEquals((await s.run(25)).reminders, 0);
  assertEquals(s.sent.length, 1);

  const day30 = await s.run(30);
  assertEquals(day30.late_fees, 1);
  assertEquals(s.counters.fees, 1);
  assertEquals(s.sent.length, 2);
  assertEquals(s.sent[1].attachments?.[0].filename, 'x-fee.pdf');

  assertEquals((await s.run(31)).late_fees, 0);
  assertEquals(s.counters.fees, 1);
  assertEquals(s.sent.length, 2);
});

Deno.test('missed days catch up once: only the late fee on day 35', async () => {
  const s = setup();
  const out = await s.run(35);
  assertEquals(out.reminders, 0);
  assertEquals(out.late_fees, 1);
  assertEquals(s.sent.length, 1);
});

Deno.test('paid invoice: nothing sent; activation safety net activates once', async () => {
  const s = setup({ state: { invoice_paid: true } as Partial<KidsEnrolmentBillingRow> });
  const out = await s.run(30);
  assertEquals(out.activated, 1);
  assertEquals(s.sent.length, 0);
  assertEquals((await s.run(31)).activated, 0);
  assertEquals(s.counters.activations, 1);
});

Deno.test('reminder email fails → released, next run sends it once', async () => {
  const s = setup({ failEmails: 1 });
  assertEquals((await s.run(20)).reminders, 0);
  assertEquals(s.e.reminder_sent_at ?? null, null);
  assertEquals((await s.run(21)).reminders, 1);
  assertEquals(s.sent.length, 1);
});

Deno.test('missing semester invoice is issued and emailed with its PDF', async () => {
  const s = setup({ state: { invoice_document_id: null } });
  const out = await s.run(0);
  assertEquals(out.invoices, 1);
  assertEquals(s.sent.length, 1);
  assertEquals(s.sent[0].attachments?.[0].filename, 'x-inv.pdf');
  assertEquals((await s.run(1)).invoices, 0);
});

Deno.test('registrations with missing PDF or emails are retried', async () => {
  const s = setup({ registrations: [{ id: 'reg-1', pdf_path: null }] });
  const out = await s.run(1);
  assertEquals(out.registrations, 1);
  assertEquals(s.delivered, ['reg-1']);
});
