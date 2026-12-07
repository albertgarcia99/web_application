import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { UnconfiguredCollectionChannel, type CollectionChannel } from '../_shared/billing/collection-channel.ts';
import type { ChargeIntentSource } from '../_shared/billing/charge-intent-copy.ts';
import {
  handleCollectionRun,
  type CollectionRunDeps,
  type SubmittedCollectionRow,
} from './handler.ts';

const CHARGE: ChargeIntentSource = {
  id: 'charge-month',
  membershipId: 'membership-1',
  clientId: 'client-1',
  periodKey: '2026-08',
  kind: 'month',
  amount: 200,
  currency: 'CHF',
  displayLabel: 'Tuesday Adults',
};

const FEE: ChargeIntentSource = {
  ...CHARGE,
  id: 'charge-fee',
  periodKey: '2026-08:fee',
  kind: 'cancel_fee',
  amount: 20,
  displayLabel: 'Tuesday Adults',
};

function baseDeps(overrides: Partial<CollectionRunDeps> = {}): CollectionRunDeps & {
  issued: string[];
  submittedIds: string[];
  drafts: number;
} {
  const issued: string[] = [];
  const submittedIds: string[] = [];
  const state = { drafts: 0 };
  return {
    channel: new UnconfiguredCollectionChannel(),
    authorize: async () => true,
    listCharges: async () => [CHARGE, FEE],
    listCopiedChargeIds: async () => [],
    insertDrafts: async (drafts) => {
      state.drafts += drafts.length;
    },
    listIntents: async () => [{
      id: 'intent-1',
      method: 'qr_invoice',
      clientActive: true,
      mandateStatus: null,
      intentStatus: 'pending',
      hasCollectionRequest: false,
      stopped: true,
    }],
    issueInvoice: async (id) => {
      issued.push(id);
    },
    submitCollection: async (id) => {
      submittedIds.push(id);
    },
    listMandates: async () => [],
    applyMandate: async () => {},
    listSubmitted: async () => [],
    applyCollection: async () => {},
    issued,
    submittedIds,
    get drafts() {
      return state.drafts;
    },
    ...overrides,
  };
}

Deno.test('the scheduler secret is required', async () => {
  const deps = baseDeps({ authorize: async () => false });
  const response = await handleCollectionRun(new Request('http://local/run', { method: 'POST' }), deps);
  assertEquals(response.status, 401);
  assertEquals(deps.issued, []);
});

Deno.test('an unconfigured channel still copies and issues, and does not collect', async () => {
  const deps = baseDeps();
  const response = await handleCollectionRun(new Request('http://local/run', {
    method: 'POST',
    headers: { 'x-scheduler-secret': 'secret' },
  }), deps);
  const body = await response.json();
  assertEquals(response.status, 200);
  assertEquals(body.copied, 2);
  assertEquals(deps.issued, ['intent-1']);
  assertEquals(deps.submittedIds, []);
  assertEquals(body.submitted, 0);
});

Deno.test('a second copy does not insert the fee or the month again', async () => {
  const deps = baseDeps({
    listCopiedChargeIds: async () => ['charge-month', 'charge-fee'],
    listIntents: async () => [{
      id: 'intent-1',
      method: 'automatic_collection',
      clientActive: true,
      mandateStatus: 'active',
      intentStatus: 'invoiced',
      hasCollectionRequest: false,
      stopped: false,
    }],
  });
  const response = await handleCollectionRun(new Request('http://local/run', { method: 'POST' }), deps);
  const body = await response.json();
  assertEquals(body.copied, 0);
  assertEquals(deps.issued, []);
  assertEquals(deps.submittedIds, []);
});

Deno.test('a configured channel submits once and ignores a stale collection snapshot', async () => {
  const applied: string[] = [];
  const channel: CollectionChannel = {
    isConfigured: () => true,
    proposeMandate: () => Promise.reject(new Error('unused')),
    readMandate: () => Promise.resolve({
      status: 'active',
      failureReason: null,
      observedAt: '2026-08-01T00:00:00.000Z',
    }),
    submitCollection: () => Promise.reject(new Error('unused')),
    readCollection: () => Promise.resolve({
      status: 'confirmed',
      failureReason: null,
      observedAt: '2026-08-01T00:00:00.000Z',
    }),
  };
  const submitted: SubmittedCollectionRow = {
    requestId: 'request-1',
    intentId: 'intent-1',
    externalRef: 'col-1',
    channelStatusAt: '2026-09-01T00:00:00.000Z',
    intentStatus: 'collection_submitted',
    chargeIntentId: 'charge-month',
    subjectId: 'subject-1',
    clientId: 'client-1',
    hasConfirmedSignal: false,
    hasReversedSignal: false,
    confirmedSource: null,
  };
  const deps = baseDeps({
    channel,
    listMandates: async () => [{
      id: 'mandate-1',
      externalRef: 'man-1',
      channelStatusAt: '2026-09-01T00:00:00.000Z',
    }],
    listSubmitted: async () => [submitted],
    applyMandate: async () => {
      applied.push('mandate');
    },
    applyCollection: async (_row, decision) => {
      applied.push(decision.signal ?? 'none');
    },
    listIntents: async () => [{
      id: 'intent-1',
      method: 'automatic_collection',
      clientActive: true,
      mandateStatus: 'active',
      intentStatus: 'invoiced',
      hasCollectionRequest: false,
      stopped: false,
    }],
  });
  await handleCollectionRun(new Request('http://local/run', { method: 'POST' }), deps);
  assertEquals(deps.submittedIds, ['intent-1']);
  assertEquals(applied, []);
});

// ---------------------------------------------------------------------------
// User Story 6 (2026-12-06): invoice email, reminder on the 20th, Admin list.
// ---------------------------------------------------------------------------

import { runNoticeSteps, type NoticeClaim, type NoticeDeps, type NoticeKind } from './handler.ts';

const NOTICES_FROM = '2026-12-01T00:00:00Z';
const BEFORE_20TH = new Date('2026-12-10T09:00:00Z');
const ON_20TH = new Date('2026-12-20T08:00:00Z'); // 09:00 Zurich

function claim(overrides: Partial<NoticeClaim> = {}): NoticeClaim {
  return {
    intentId: 'm-unpaid',
    claimKind: 'month',
    periodKey: '2026-12',
    intentStatus: 'invoiced',
    amount: 200,
    currency: 'CHF',
    createdAt: '2026-12-01T00:10:00Z',
    documentNr: 'RE-1',
    documentExternalId: 'ext-1',
    clientName: 'Anna',
    clientEmail: 'anna@example.test',
    clientActive: true,
    ...overrides,
  };
}

interface FakeState {
  sent: Array<{ to: string; subject: string; attachments: number }>;
  notices: Map<string, { status: 'sent' | 'failed'; attempts: number; error: string | null }>;
  digests: Map<string, { status: 'sent' | 'failed'; openCount: number; openTotal: number }>;
  moneyWrites: number;
}

function noticeDeps(
  claims: NoticeClaim[],
  now: Date,
  state: FakeState,
  overrides: Partial<NoticeDeps> = {},
): NoticeDeps {
  return {
    now: () => now,
    noticesFrom: async () => NOTICES_FROM,
    listClaims: async () => claims,
    listNotices: async () =>
      [...state.notices.entries()].map(([key, value]) => {
        const [intentId, kind] = key.split('|');
        return { intentId, kind: kind as NoticeKind, status: value.status };
      }),
    listDigests: async (periodKey) =>
      [...state.digests.entries()]
        .filter(([key]) => key.startsWith(`${periodKey}|`))
        .map(([key, value]) => ({ periodKey, adminId: key.split('|')[1], status: value.status })),
    listAdmins: async () => [
      { id: 'admin-1', email: 'albert@example.test', name: 'Albert' },
      { id: 'admin-2', email: 'it@example.test', name: null },
    ],
    fetchPdf: async (externalId) => ({ fileName: `${externalId}.pdf`, bytes: new Uint8Array([1, 2, 3]) }),
    send: async (input) => {
      state.sent.push({ to: input.to, subject: input.subject, attachments: input.attachments?.length ?? 0 });
      return { sent: true };
    },
    recordNotice: async (intentId, kind, status, error) => {
      const key = `${intentId}|${kind}`;
      const previous = state.notices.get(key);
      state.notices.set(key, { status, attempts: (previous?.attempts ?? 0) + 1, error });
    },
    recordDigest: async (periodKey, adminId, status, openCount, openTotal) => {
      state.digests.set(`${periodKey}|${adminId}`, { status, openCount, openTotal });
    },
    ...overrides,
  };
}

function freshState(): FakeState {
  return { sent: [], notices: new Map(), digests: new Map(), moneyWrites: 0 };
}

Deno.test('US6: the invoice email is sent once per new claim across two runs, with the PDF', async () => {
  const state = freshState();
  const claims = [claim(), claim({ intentId: 'fee-1', claimKind: 'cancel_fee', periodKey: '2026-11:fee', amount: 20 })];
  const first = await runNoticeSteps(noticeDeps(claims, BEFORE_20TH, state));
  const second = await runNoticeSteps(noticeDeps(claims, BEFORE_20TH, state));
  assertEquals(first.invoiceEmails, 2);
  assertEquals(second.invoiceEmails, 0);
  assertEquals(state.sent.length, 2);
  assertEquals(state.sent.every((mail) => mail.attachments === 1), true);
});

Deno.test('US6: claims created before the cutoff or not yet issued get no invoice email', async () => {
  const state = freshState();
  const claims = [
    claim({ intentId: 'old', createdAt: '2026-11-01T00:00:00Z' }),
    claim({ intentId: 'not-issued', intentStatus: 'pending', documentExternalId: null, documentNr: null }),
  ];
  const result = await runNoticeSteps(noticeDeps(claims, BEFORE_20TH, state));
  assertEquals(result.invoiceEmails, 0);
  assertEquals(state.sent.length, 0);
});

Deno.test('US6: a failed invoice email is recorded and retried on the next run', async () => {
  const state = freshState();
  let fail = true;
  const deps = () =>
    noticeDeps([claim()], BEFORE_20TH, state, {
      send: async (input) => {
        if (fail) return { sent: false, error: 'provider down' };
        state.sent.push({ to: input.to, subject: input.subject, attachments: 1 });
        return { sent: true };
      },
    });
  const first = await runNoticeSteps(deps());
  assertEquals(first.noticeFailures, 1);
  assertEquals(state.notices.get('m-unpaid|invoice_email')?.status, 'failed');
  fail = false;
  const second = await runNoticeSteps(deps());
  assertEquals(second.invoiceEmails, 1);
  assertEquals(state.notices.get('m-unpaid|invoice_email'), { status: 'sent', attempts: 2, error: null });
});

Deno.test('US6: a client without an email is recorded as failed, never thrown', async () => {
  const state = freshState();
  const result = await runNoticeSteps(noticeDeps([claim({ clientEmail: null })], BEFORE_20TH, state));
  assertEquals(result.noticeFailures, 1);
  assertEquals(state.notices.get('m-unpaid|invoice_email')?.error, 'no_email');
});

Deno.test('US6: no reminder and no Admin list before the 20th', async () => {
  const state = freshState();
  state.notices.set('m-unpaid|invoice_email', { status: 'sent', attempts: 1, error: null });
  const result = await runNoticeSteps(noticeDeps([claim()], BEFORE_20TH, state));
  assertEquals(result.reminders, 0);
  assertEquals(result.digests, 0);
});

Deno.test('US6: on the 20th only unpaid month claims get one reminder, and only once', async () => {
  const state = freshState();
  const claims = [
    claim(),
    claim({ intentId: 'm-paid', intentStatus: 'paid', clientEmail: 'paid@example.test' }),
    claim({ intentId: 'm-debit', intentStatus: 'collection_submitted', clientEmail: 'debit@example.test' }),
    claim({ intentId: 'fee-1', claimKind: 'cancel_fee', periodKey: '2026-11:fee', clientEmail: 'fee@example.test' }),
  ];
  for (const c of claims) state.notices.set(`${c.intentId}|invoice_email`, { status: 'sent', attempts: 1, error: null });

  const first = await runNoticeSteps(noticeDeps(claims, ON_20TH, state));
  const second = await runNoticeSteps(noticeDeps(claims, ON_20TH, state));

  assertEquals(first.reminders, 1);
  assertEquals(second.reminders, 0);
  const reminders = state.sent.filter((mail) => mail.to.endsWith('example.test') && !mail.to.startsWith('albert') && !mail.to.startsWith('it@'));
  assertEquals(reminders.map((mail) => mail.to), ['anna@example.test']);
  assertEquals(reminders[0].attachments, 1);
});

Deno.test('US6: each Admin gets one list after the reminders, with the open total', async () => {
  const state = freshState();
  const claims = [
    claim(),
    claim({ intentId: 'm-2', amount: 150, clientEmail: null }),
    claim({ intentId: 'm-debit', intentStatus: 'collection_submitted', amount: 99 }),
    claim({ intentId: 'm-paid', intentStatus: 'paid' }),
  ];
  for (const c of claims) state.notices.set(`${c.intentId}|invoice_email`, { status: 'sent', attempts: 1, error: null });

  const first = await runNoticeSteps(noticeDeps(claims, ON_20TH, state));
  const second = await runNoticeSteps(noticeDeps(claims, ON_20TH, state));

  assertEquals(first.digests, 2);
  assertEquals(second.digests, 0);
  assertEquals(state.digests.get('2026-12|admin-1'), { status: 'sent', openCount: 2, openTotal: 350 });
  // The reminder for m-2 failed (no email) before the list was built.
  assertEquals(state.notices.get('m-2|reminder')?.status, 'failed');
  const order = state.sent.map((mail) => mail.to);
  assert(order.indexOf('anna@example.test') < order.indexOf('albert@example.test'));
});

Deno.test('US6: all paid still sends each Admin one short list', async () => {
  const state = freshState();
  const result = await runNoticeSteps(noticeDeps([claim({ intentStatus: 'paid' })], ON_20TH, state));
  assertEquals(result.digests, 2);
  assertEquals(state.digests.get('2026-12|admin-2')?.openCount, 0);
});

Deno.test('US6: nothing is sent for the previous month on the 1st', async () => {
  const state = freshState();
  state.notices.set('m-unpaid|invoice_email', { status: 'sent', attempts: 1, error: null });
  const result = await runNoticeSteps(noticeDeps([claim()], new Date('2027-01-01T08:00:00Z'), state));
  assertEquals(result.reminders, 0);
  assertEquals(result.digests, 0);
});

Deno.test('US6: a failing step does not stop the others', async () => {
  const state = freshState();
  const result = await runNoticeSteps(noticeDeps([claim()], ON_20TH, state, {
    fetchPdf: async () => {
      throw new Error('bexio down');
    },
  }));
  assertEquals(result.invoiceEmails, 0);
  assertEquals(result.reminders, 0);
  assertEquals(result.digests, 2);
  assert(result.noticeFailures >= 2);
});

Deno.test('US6: the run handler calls the notice steps and no money writer from them', async () => {
  const state = freshState();
  let applyCalls = 0;
  const deps = baseDeps({
    listIntents: async () => [],
    applyCollection: async () => {
      applyCalls += 1;
    },
    notices: noticeDeps([claim()], ON_20TH, state),
  });
  const response = await handleCollectionRun(new Request('http://local/run', { method: 'POST' }), deps);
  const body = await response.json();
  assertEquals(body.invoiceEmails, 1);
  assertEquals(body.reminders, 1);
  assertEquals(body.digests, 2);
  assertEquals(applyCalls, 0);
  assertEquals(deps.issued, []);
});
