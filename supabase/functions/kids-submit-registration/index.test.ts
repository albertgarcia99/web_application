/**
 * kids-submit-registration tests (T021).
 * Run with: deno test --allow-env --allow-net=none
 */

import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createSubmitRegistrationHandler } from './handler.ts';
import { fakeDb, OTHER_PARENT, PARENT, post, sqlError } from '../_shared/kids/fake-db.ts';
import type { SendEmailInput } from '../_shared/billing/mailer.ts';

const REG = '99999999-9999-4999-8999-999999999999';
const CHILD = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function payload(overrides: Record<string, unknown> = {}, child: Record<string, unknown> = {}) {
  return {
    language: 'IT',
    guardian: {
      name: 'Maria Rossi', relationship: 'mother', address: 'Via Roma 1', postal_code_city: '6900 Lugano',
      phone: '+41 79 000 00 00', email: 'maria@example.invalid', billing_address: null,
    },
    emergency: { name: 'Nonna Rossi', relationship: 'nonna', phone: '+41 79 111 11 11' },
    children: [{
      child_id: null, first_name: 'Luca', last_name: 'Rossi', date_of_birth: '2018-05-04', school: 'Scuola',
      experience: 'none', other_sports: '', programme: 'padel_school', preferred_weekdays: [3],
      duration_minutes: 60, days_per_week: 1, has_medical_info: false, medical_details: null, photo_video_consent: true,
      ...child,
    }],
    accepted: { correct_and_authorised: true, conditions: true, photo_choice: true },
    conditions_version: 'kids-2027-spring-v1',
    signature: { name: 'Maria Rossi', place: 'Lugano' },
    ...overrides,
  };
}

function setup(opts: { emailFails?: boolean; rpcError?: string; inactive?: boolean; uploadFails?: boolean } = {}) {
  const sent: SendEmailInput[] = [];
  const db = fakeDb({
    users: { 'parent-token': PARENT, 'other-token': OTHER_PARENT },
    uploadFails: opts.uploadFails,
    tables: {
      profiles: [
        { id: PARENT, role: 'student', is_active: !opts.inactive },
        { id: OTHER_PARENT, role: 'student', is_active: true },
      ],
    },
    rpc: {
      kids_submit_registration: (args) => {
        if (opts.rpcError) throw sqlError(opts.rpcError);
        const p = args.p_payload as ReturnType<typeof payload>;
        db.tables.kids_registrations = [{
          id: REG, parent_id: args.p_parent, language: p.language, guardian_name: p.guardian.name,
          guardian_relationship: p.guardian.relationship, address: p.guardian.address,
          postal_code_city: p.guardian.postal_code_city, phone: p.guardian.phone, email: p.guardian.email,
          billing_address: p.guardian.billing_address, emergency_name: p.emergency.name,
          emergency_relationship: p.emergency.relationship, emergency_phone: p.emergency.phone,
          signed_name: p.signature.name, signed_place: p.signature.place, signed_at: '2026-12-07T13:00:00Z',
          conditions_version: p.conditions_version, pdf_path: null, academy_emailed_at: null, parent_emailed_at: null,
        }];
        db.tables.kids_registration_children = p.children.map((c) => ({ ...c, registration_id: REG, child_id: CHILD }));
        return { registration_id: REG, children: [{ child_id: CHILD }] };
      },
    },
  });
  const handler = createSubmitRegistrationHandler({
    db,
    academyEmail: 'academy@example.invalid',
    sendEmail: async (input) => {
      sent.push(input);
      return opts.emailFails ? { sent: false, error: 'down' } : { sent: true };
    },
  });
  return { db, sent, handler };
}

Deno.test('401 without JWT, 403 for an inactive client', async () => {
  assertEquals((await setup().handler(post(payload(), ''))).status, 401);
  const res = await setup({ inactive: true }).handler(post(payload(), 'parent-token'));
  assertEquals(res.status, 403);
  assertEquals((await res.json()).error, 'client_inactive');
});

Deno.test('a child of another parent is refused with 403', async () => {
  const res = await setup({ rpcError: 'child_not_owned' }).handler(post(payload({}, { child_id: CHILD }), 'parent-token'));
  assertEquals(res.status, 403);
  assertEquals((await res.json()).error, 'child_not_owned');
});

Deno.test('Padel School with 90 minutes is 422 product_not_allowed', async () => {
  const { handler, db } = setup();
  const res = await handler(post(payload({}, { duration_minutes: 90 }), 'parent-token'));
  assertEquals(res.status, 422);
  const body = await res.json();
  assertEquals(body.error, 'product_not_allowed');
  assertEquals(body.fields, ['children.0.product']);
  assert(!db.calls.some((c) => c.op === 'rpc'));
});

Deno.test('a missing acceptance is 422 invalid_registration with the field name', async () => {
  const res = await setup().handler(post(payload({ accepted: { correct_and_authorised: true, conditions: false, photo_choice: true } }), 'parent-token'));
  assertEquals(res.status, 422);
  const body = await res.json();
  assertEquals(body.error, 'invalid_registration');
  assert(body.fields.includes('accepted.conditions'));
});

Deno.test('success: PDF stored under the parent folder, both emails in the right language', async () => {
  const { handler, db, sent } = setup();
  const res = await handler(post(payload(), 'parent-token'));
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.registration_id, REG);
  assert(body.pdf_url.includes(`${PARENT}/${REG}.pdf`));
  assertEquals(db.tables.kids_registrations[0].pdf_path, `${PARENT}/${REG}.pdf`);
  assertEquals(sent.length, 2);
  assertEquals(sent[0].to, 'academy@example.invalid');
  assertEquals(sent[1].to, 'maria@example.invalid');
  assert(sent[1].subject.startsWith('Iscrizione'));
  assert(sent[1].html.includes('Buongiorno'));
  assertEquals(sent[1].attachments?.length, 1);
  assert(db.tables.kids_registrations[0].academy_emailed_at);
  assert(db.tables.kids_registrations[0].parent_emailed_at);
  // The rpc receives the caller as parent, never a parent id from the browser.
  const call = db.calls.find((c) => c.op === 'rpc');
  assertEquals((call?.payload as Record<string, unknown>).p_parent, PARENT);
});

Deno.test('email failure still returns 200 and leaves the timestamps null', async () => {
  const { handler, db } = setup({ emailFails: true });
  const res = await handler(post(payload(), 'parent-token'));
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.academy_emailed, false);
  assertEquals(db.tables.kids_registrations[0].academy_emailed_at, null);
  assertEquals(db.tables.kids_registrations[0].parent_emailed_at, null);
});

Deno.test('PDF storage failure keeps the registration', async () => {
  const { handler, db, sent } = setup({ uploadFails: true });
  const res = await handler(post(payload(), 'parent-token'));
  assertEquals(res.status, 200);
  assertEquals((await res.json()).pdf_url, null);
  assertEquals(db.tables.kids_registrations.length, 1);
  assertEquals(sent.length, 0);
});
