/** activity-reminders handler tests (feature 018). Run with: deno test --allow-env --allow-net=none */
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createActivityRemindersHandler, type ReminderRow } from './handler.ts';
import { fakeDb, PARENT } from '../_shared/kids/fake-db.ts';
import type { SendEmailInput, SendEmailResult } from '../_shared/billing/mailer.ts';

const LESSON: ReminderRow = {
  kind: 'lesson', subject_id: 'b0000000-0000-4000-8000-000000000001', recipient_id: PARENT,
  email: 'ana@example.invalid', first_name: 'Ana', language: 'EN', title: 'Private lesson', child_name: null,
  starts_at: '2026-12-21T08:00:00+00:00', ends_at: '2026-12-21T09:00:00+00:00',
  start_date: '2026-12-21', end_date: '2026-12-21', all_day: false, schedule_text: null, practical_info: null,
};
const CAMP: ReminderRow = {
  ...LESSON, kind: 'camp', subject_id: 'd0000000-0000-4000-8000-000000000001', title: 'Xmas camp', child_name: 'Lia B',
  start_date: '2026-12-21', end_date: '2026-12-23', all_day: true, schedule_text: '9:30–16:00', practical_info: 'Bring water',
};

function setup(rows: ReminderRow[], opts: { claimed?: string[]; sendResult?: SendEmailResult; secret?: string } = {}) {
  const claims = new Set(opts.claimed ?? []);
  const released: string[] = [];
  const marked: string[] = [];
  const db = fakeDb({
    tables: { notifications_log: [] },
    rpc: {
      activity_reminders_due: () => rows,
      claim_client_email: (a) => {
        const k = String(a.p_subject);
        if (claims.has(k)) return false;
        claims.add(k);
        return true;
      },
      mark_client_email_sent: (a) => { marked.push(String(a.p_subject)); return null; },
      release_client_email: (a) => { released.push(String(a.p_subject)); claims.delete(String(a.p_subject)); return null; },
    },
  });
  const mails: SendEmailInput[] = [];
  const handler = createActivityRemindersHandler({
    authorize: (s) => Promise.resolve(s === (opts.secret ?? 'good')),
    db,
    sendEmail: (m) => { mails.push(m); return Promise.resolve(opts.sendResult ?? { sent: true }); },
    now: () => new Date('2026-12-20T09:00:00Z'),
  });
  const run = (secret = 'good') => handler(new Request('http://x', { method: 'POST', headers: { 'x-scheduler-secret': secret }, body: '{}' }));
  return { db, mails, run, released, marked };
}

Deno.test('401 without the scheduler secret', async () => {
  const { run, mails } = setup([LESSON]);
  assertEquals((await run('bad')).status, 401);
  assertEquals(mails.length, 0);
});

Deno.test('sends one reminder per due item, with the calendar file, and logs it', async () => {
  const { run, mails, db, marked } = setup([LESSON, CAMP]);
  const body = await (await run()).json();
  assertEquals(body, { due: 2, sent: 2, failed: 0, skipped: 0 });
  assertEquals(mails.length, 2);
  assert(mails[0].subject.startsWith('Reminder: Private lesson'));
  const ics = new TextDecoder().decode(mails[0].attachments![0].bytes);
  assert(ics.includes('DTSTART:20261221T080000Z'));
  assert(new TextDecoder().decode(mails[1].attachments![0].bytes).includes('SUMMARY:Xmas camp – Lia B'));
  assertEquals(marked.length, 2);
  assertEquals(db.tables.notifications_log[0].booking_id, LESSON.subject_id);
  assertEquals(db.tables.notifications_log[1].camp_registration_id, CAMP.subject_id);
});

Deno.test('an item already claimed is not sent again', async () => {
  const { run, mails } = setup([LESSON], { claimed: [LESSON.subject_id] });
  assertEquals((await (await run()).json()).skipped, 1);
  assertEquals(mails.length, 0);
});

Deno.test('a failed send releases the claim so the next run retries', async () => {
  const { run, released, db } = setup([LESSON], { sendResult: { sent: false, error: 'down' } });
  assertEquals((await (await run()).json()).failed, 1);
  assertEquals(released, [LESSON.subject_id]);
  assertEquals(db.tables.notifications_log[0].status, 'failed');
});
