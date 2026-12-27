import { assert, assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  buildDigest,
  classifyForReminder,
  digestEmailHtml,
  digestEmailSubject,
  feePreview,
  monthLabel,
  reminderEmailHtml,
  reminderEmailSubject,
  reminderPeriod,
  shouldEmailInvoice,
  zurichNow,
  type DigestLine,
} from './membership-notices.ts';

// Zurich is UTC+1 in winter (CET) and UTC+2 in summer (CEST).

Deno.test('zurichNow converts UTC to Zurich wall time in winter and summer', () => {
  assertEquals(zurichNow(new Date('2026-12-20T07:00:00Z')), { year: 2026, month: 12, day: 20, hour: 8, minute: 0 });
  assertEquals(zurichNow(new Date('2026-07-20T06:00:00Z')), { year: 2026, month: 7, day: 20, hour: 8, minute: 0 });
});

Deno.test('no reminder period on the 19th late evening', () => {
  assertEquals(reminderPeriod(new Date('2026-12-19T22:59:00Z')), null); // 23:59 Zurich
});

Deno.test('no reminder period on the 20th before 08:00 Zurich', () => {
  assertEquals(reminderPeriod(new Date('2026-12-20T06:59:00Z')), null); // 07:59 Zurich
});

Deno.test('reminder period opens on the 20th at 08:00 Zurich', () => {
  assertEquals(reminderPeriod(new Date('2026-12-20T07:00:00Z')), '2026-12');
});

Deno.test('reminder period opens at 08:00 Zurich in summer time too', () => {
  assertEquals(reminderPeriod(new Date('2026-07-20T05:59:00Z')), null); // 07:59 CEST
  assertEquals(reminderPeriod(new Date('2026-07-20T06:00:00Z')), '2026-07');
});

Deno.test('catch-up: still the current month later in the month, including the last evening', () => {
  assertEquals(reminderPeriod(new Date('2026-12-24T03:00:00Z')), '2026-12'); // 04:00, before 08:00 on a later day
  assertEquals(reminderPeriod(new Date('2026-12-31T22:30:00Z')), '2026-12'); // 23:30 on the 31st
});

Deno.test('never the previous month on the 1st of the next month', () => {
  assertEquals(reminderPeriod(new Date('2026-12-31T23:30:00Z')), null); // 00:30 on 1 January in Zurich
  assertEquals(reminderPeriod(new Date('2027-01-01T09:00:00Z')), null);
});

const PERIOD = '2026-12';

Deno.test('unpaid month claims of the period are reminded', () => {
  for (const status of ['invoiced', 'collection_failed', 'reversed']) {
    assertEquals(classifyForReminder({ claimKind: 'month', periodKey: PERIOD, intentStatus: status }, PERIOD), 'remind', status);
  }
});

Deno.test('a collection in progress is listed apart, not reminded', () => {
  assertEquals(
    classifyForReminder({ claimKind: 'month', periodKey: PERIOD, intentStatus: 'collection_submitted' }, PERIOD),
    'in_progress',
  );
});

Deno.test('paid and not-yet-issued month claims are skipped', () => {
  assertEquals(classifyForReminder({ claimKind: 'month', periodKey: PERIOD, intentStatus: 'paid' }, PERIOD), 'skip');
  assertEquals(classifyForReminder({ claimKind: 'month', periodKey: PERIOD, intentStatus: 'pending' }, PERIOD), 'skip');
});

Deno.test('cancel-fee claims and other months are never reminded', () => {
  assertEquals(
    classifyForReminder({ claimKind: 'cancel_fee', periodKey: '2026-11:fee', intentStatus: 'invoiced' }, PERIOD),
    'skip',
  );
  assertEquals(classifyForReminder({ claimKind: 'month', periodKey: '2026-11', intentStatus: 'invoiced' }, PERIOD), 'skip');
});

Deno.test('fee preview is the fixed CHF 20 reminder fee', () => {
  assertEquals(feePreview(240), 20);
  assertEquals(feePreview(490), 20);
});

Deno.test('invoice email only for issued claims created after the cutoff', () => {
  const from = '2026-12-10T00:00:00Z';
  assertEquals(shouldEmailInvoice({ createdAt: '2026-12-11T00:00:00Z', documentExternalId: '42' }, from), true);
  assertEquals(shouldEmailInvoice({ createdAt: '2026-12-01T00:00:00Z', documentExternalId: '42' }, from), false);
  assertEquals(shouldEmailInvoice({ createdAt: '2026-12-11T00:00:00Z', documentExternalId: null }, from), false);
  assertEquals(shouldEmailInvoice({ createdAt: '2026-12-11T00:00:00Z', documentExternalId: '42' }, null), false);
});

function line(overrides: Partial<DigestLine> = {}): DigestLine {
  return {
    intentId: 'i1',
    clientName: 'Anna Muster',
    clientEmail: 'anna@example.test',
    clientActive: true,
    amount: 200,
    documentNr: 'RE-1001',
    inProgress: false,
    reminderFailed: false,
    ...overrides,
  };
}

Deno.test('digest totals only the open claims and keeps collections in progress apart', () => {
  const digest = buildDigest(PERIOD, [
    line(),
    line({ intentId: 'i2', amount: 150.5, clientActive: false, reminderFailed: true }),
    line({ intentId: 'i3', amount: 99, inProgress: true }),
  ]);
  assertEquals(digest.openCount, 2);
  assertEquals(digest.openTotal, 350.5);
  assertEquals(digest.inProgress.length, 1);
  assertEquals(digest.allPaid, false);
});

Deno.test('digest says all paid when nothing is open', () => {
  const digest = buildDigest(PERIOD, []);
  assertEquals(digest.allPaid, true);
  assertStringIncludes(digestEmailHtml(digest), 'All membership invoices for December 2026 are paid');
});

Deno.test('digest email lists name, email, amount, invoice number, flags and total', () => {
  const html = digestEmailHtml(buildDigest(PERIOD, [
    line(),
    line({ intentId: 'i2', clientName: 'Ben <b>', clientActive: false, reminderFailed: true, amount: 100 }),
    line({ intentId: 'i3', inProgress: true, amount: 50 }),
  ]));
  assertStringIncludes(html, 'Anna Muster');
  assertStringIncludes(html, 'anna@example.test');
  assertStringIncludes(html, 'RE-1001');
  assertStringIncludes(html, '300.00 CHF');
  assertStringIncludes(html, 'deactivated');
  assertStringIncludes(html, 'reminder not delivered');
  assertStringIncludes(html, 'Collection in progress');
  assertStringIncludes(html, 'Ben &lt;b&gt;');
  assertStringIncludes(digestEmailSubject(PERIOD), 'December 2026');
});

Deno.test('reminder email names month, amount, invoice number, the fee in CHF and the next month', () => {
  const html = reminderEmailHtml({ name: 'Anna', periodKey: PERIOD, amount: 185, currency: 'CHF', documentNr: 'RE-1001' });
  assertStringIncludes(html, 'Hello Anna,');
  assertStringIncludes(html, 'December 2026');
  assertStringIncludes(html, '185.00 CHF');
  assertStringIncludes(html, 'RE-1001');
  assertStringIncludes(html, '20.00 CHF');
  assertStringIncludes(html, 'Mahngebühr');
  assert(!html.includes('not renewed'));
  assertStringIncludes(html, '1 January 2027');
  assertStringIncludes(html, 'January 2027');
  assertStringIncludes(html, 'Hallo Anna,');
  assert(reminderEmailSubject('RE-1001').includes('RE-1001'));
});

Deno.test('month label in English', () => {
  assertEquals(monthLabel('2026-08'), 'August 2026');
  assertEquals(monthLabel('2027-01'), 'January 2027');
});
