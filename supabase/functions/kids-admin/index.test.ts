/**
 * kids-admin handler tests (T012, T031, T044).
 * Run with: deno test --allow-env --allow-net=none
 */

import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createKidsAdminHandler } from './handler.ts';
import { ADMIN, fakeDb, PARENT, post, sqlError } from '../_shared/kids/fake-db.ts';

const SEM = '44444444-4444-4444-8444-444444444444';
const ENR = '55555555-5555-4555-8555-555555555555';
const G1 = '66666666-6666-4666-8666-666666666666';
const G2 = '77777777-7777-4777-8777-777777777777';
const REG = '88888888-8888-4888-8888-888888888888';

function setup(rpc: Record<string, (a: Record<string, unknown>) => unknown> = {}, extra: Record<string, Record<string, unknown>[]> = {}) {
  const db = fakeDb({
    users: { 'admin-token': ADMIN, 'parent-token': PARENT },
    tables: {
      profiles: [
        { id: ADMIN, role: 'admin', is_active: true },
        { id: PARENT, role: 'student', is_active: true },
      ],
      kids_semesters: [{ id: SEM, name: 'Spring 2027', starts_on: '2027-01-04', ends_on: '2027-07-02', status: 'draft' }],
      ...extra,
    },
    rpc,
  });
  const logs: Record<string, unknown>[] = [];
  return { db, logs };
}

Deno.test('401 without a JWT and 403 for a non-admin', async () => {
  const { db } = setup();
  const handler = createKidsAdminHandler({ db });
  assertEquals((await handler(post({ action: 'semester_save' }, ''))).status, 401);
  assertEquals((await handler(post({ action: 'semester_save' }, 'unknown'))).status, 401);
  const res = await handler(post({ action: 'semester_save' }, 'parent-token'));
  assertEquals(res.status, 403);
  assertEquals((await res.json()).error, 'forbidden');
});

Deno.test('semester status change is recorded with the Admin', async () => {
  const { db, logs } = setup();
  const handler = createKidsAdminHandler({ db, log: (e) => logs.push(e) });
  const res = await handler(post({
    action: 'semester_save',
    semester: { id: SEM, name: 'Spring 2027', starts_on: '2027-01-04', ends_on: '2027-07-02', status: 'open' },
  }));
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.status_changed, true);
  assertEquals(db.tables.kids_semesters[0].status, 'open');
  assertEquals(db.tables.kids_semesters[0].updated_by, ADMIN);
  assert(logs.some((l) => l.event === 'semester_status_changed' && l.to === 'open' && l.actor === ADMIN));
});

Deno.test('semester with end before start is refused', async () => {
  const { db } = setup();
  const res = await createKidsAdminHandler({ db })(post({
    action: 'semester_save', semester: { name: 'X', starts_on: '2027-07-02', ends_on: '2027-01-04' },
  }));
  assertEquals(res.status, 422);
});

Deno.test('closure must be inside the semester', async () => {
  const { db } = setup();
  const handler = createKidsAdminHandler({ db });
  const bad = await handler(post({
    action: 'closure_save',
    closure: { semester_id: SEM, starts_on: '2026-12-20', ends_on: '2027-01-05', reason_type: 'school_holiday' },
  }));
  assertEquals(bad.status, 422);
  const ok = await handler(post({
    action: 'closure_save',
    closure: { semester_id: SEM, starts_on: '2027-03-26', ends_on: '2027-03-26', reason_type: 'school_free_day', note: 'Karfreitag' },
  }));
  assertEquals(ok.status, 200);
});

Deno.test('a Kids group of 75 minutes is refused; 60 and 90 are accepted as program kids', async () => {
  const { db } = setup();
  const handler = createKidsAdminHandler({ db });
  const bad = await handler(post({
    action: 'group_save', group: { name: 'Mon', weekday: 1, start_time: '16:00', end_time: '17:15' },
  }));
  assertEquals(bad.status, 422);
  assertEquals((await bad.json()).error, 'group_duration_invalid');
  const ok = await handler(post({
    action: 'group_save', group: { name: 'Wed 90', weekday: 3, start_time: '16:00', end_time: '17:30', capacity: 6 },
  }));
  assertEquals(ok.status, 200);
  assertEquals((await ok.json()).group.program, 'kids');
  const weekend = await handler(post({
    action: 'group_save', group: { name: 'Sat', weekday: 6, start_time: '10:00', end_time: '11:00' },
  }));
  assertEquals(weekend.status, 422);
});

Deno.test('an adult group cannot be edited from the Kids panel', async () => {
  const { db } = setup({}, { groups: [{ id: G1, program: 'adults' }] });
  const res = await createKidsAdminHandler({ db })(post({
    action: 'group_save', group: { id: G1, name: 'Adults', weekday: 1, start_time: '18:00', end_time: '19:00' },
  }));
  assertEquals(res.status, 409);
});

Deno.test('assign: wrong duration and same weekday come back as 422', async () => {
  for (const code of ['group_duration_mismatch', 'groups_same_weekday']) {
    const { db } = setup({ kids_admin_assign: () => { throw sqlError(code); } });
    const res = await createKidsAdminHandler({ db })(post({ action: 'assign', enrolment_id: ENR, group_ids: [G1, G2] }));
    assertEquals(res.status, 422);
    assertEquals((await res.json()).error, code);
  }
});

Deno.test('assign passes the Admin as actor and issues the invoice', async () => {
  let issuedFor = '';
  const { db } = setup({ kids_admin_assign: (a) => ({ enrolment_id: a.p_enrolment_id, sessions: 20, total_amount: 500 }) });
  const res = await createKidsAdminHandler({
    db,
    issueInvoiceAndNotify: async (id) => { issuedFor = id; return { issued: true, document_nr: 'RE-1', emailed: true }; },
  })(post({ action: 'assign', enrolment_id: ENR, group_ids: [G1] }));
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.invoice.issued, true);
  assertEquals(issuedFor, ENR);
  const call = db.calls.find((c) => c.op === 'rpc' && c.table === 'kids_admin_assign');
  assertEquals((call?.payload as Record<string, unknown>).p_actor, ADMIN);
});

Deno.test('assign keeps the assignment when the invoice fails', async () => {
  const { db } = setup({ kids_admin_assign: () => ({ sessions: 20 }) });
  const res = await createKidsAdminHandler({
    db,
    issueInvoiceAndNotify: async () => { const e = new Error('down'); e.name = 'ProviderUnavailableError'; throw e; },
  })(post({ action: 'assign', enrolment_id: ENR, group_ids: [G1] }));
  assertEquals(res.status, 200);
  assertEquals((await res.json()).invoice, { issued: false, error: 'ProviderUnavailableError' });
});

Deno.test('change_product after the invoice and cancel before Bexio cancel come back as 409', async () => {
  const { db } = setup({
    kids_admin_change_product: () => { throw sqlError('invoice_already_issued'); },
    kids_admin_cancel: () => { throw sqlError('invoice_not_cancelled'); },
  });
  const handler = createKidsAdminHandler({ db });
  const a = await handler(post({
    action: 'change_product', enrolment_id: ENR, programme: 'competition_team', duration_minutes: 90, days_per_week: 2, reason: 'x',
  }));
  assertEquals(a.status, 409);
  const b = await handler(post({ action: 'cancel', enrolment_id: ENR, reason: 'x' }));
  assertEquals(b.status, 409);
  assertEquals((await b.json()).error, 'invoice_not_cancelled');
});

Deno.test('registration_pdf returns a signed URL', async () => {
  const { db } = setup({}, { kids_registrations: [{ id: REG, pdf_path: `${PARENT}/${REG}.pdf` }] });
  const res = await createKidsAdminHandler({ db })(post({ action: 'registration_pdf', registration_id: REG }));
  assertEquals(res.status, 200);
  assert((await res.json()).url.includes(`${PARENT}/${REG}.pdf`));
});

Deno.test('unknown action is 400 and non-uuid ids are refused', async () => {
  const { db } = setup();
  const handler = createKidsAdminHandler({ db });
  assertEquals((await handler(post({ action: 'drop_tables' }))).status, 400);
  assertEquals((await handler(post({ action: 'cancel', enrolment_id: "x' or 1=1" }))).status, 422);
});
