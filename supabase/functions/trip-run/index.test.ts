import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import type { AccountingProvider } from '../_shared/billing/accounting-provider.ts';
import { ProviderConfigError } from '../_shared/billing/accounting-provider.ts';
import type { SendEmailInput } from '../_shared/billing/mailer.ts';
import type { TripMessage } from '../_shared/trips/trip-copy.ts';
import { message } from '../_shared/trips/trip-fixtures.ts';
import { createTripRunHandler } from './handler.ts';

function setup(opts: { messages?: TripMessage[]; bexioDown?: boolean; sendFails?: boolean } = {}) {
  const order: string[] = [];
  const finished: Record<string, unknown>[] = [];
  const emails: SendEmailInput[] = [];
  const logs: string[] = [];
  const queue = [...(opts.messages ?? [])];
  const work = [{ registration_id: 'reg', action: 'issue' }];
  const handler = createTripRunHandler({
    authorize: async (s) => s === 'ok',
    now: () => new Date('2027-01-10T10:00:00Z'),
    academyEmail: 'academy@example.test',
    loadBexio: async () => {
      if (opts.bexioDown) throw new ProviderConfigError('not connected', ['status']);
      return { provider: { getInvoicePdf: async () => ({ bytes: new Uint8Array([1]), fileName: 'RE-1.pdf' }) } as unknown as AccountingProvider, config: {} as never };
    },
    sendEmail: async (input) => { emails.push(input); return { sent: !opts.sendFails, error: opts.sendFails ? 'secret detail a@example.test' : undefined }; },
    db: {
      select: (async () => []) as never,
      insert: (async () => []) as never,
      rpc: (async (fn: string, args: Record<string, unknown>) => {
        if (order.at(-1) !== fn) order.push(fn);
        if (fn === 'trip_claim_work') return work.splice(0, 1);
        if (fn === 'trip_invoice_data') return null;
        if (fn === 'trip_claim_messages') return queue.length ? [queue[0].id] : [];
        if (fn === 'trip_message_data') return queue.shift();
        if (fn === 'trip_finish_message') finished.push(args);
        return null;
      }) as never,
    },
    log: (e) => logs.push(JSON.stringify(e)),
  });
  const run = (secret = 'ok', method = 'POST') => handler(new Request('http://x', { method, headers: { 'x-scheduler-secret': secret } }));
  return { run, order, finished, emails, logs };
}

Deno.test('refuses calls without the secret and does nothing', async () => {
  const s = setup({ messages: [message()] });
  assertEquals((await s.run('wrong')).status, 401);
  assertEquals((await s.run('ok', 'GET')).status, 405);
  assertEquals(s.order, []);
});

Deno.test('steps in order: deadlines, Bexio, WhatsApp list, emails', async () => {
  const s = setup({ messages: [message()] });
  assertEquals(await (await s.run()).json(), { ok: true, worked: 1, sent: 1, failed: 0 });
  assertEquals(s.order.filter((f) => ['trips_apply_deadlines', 'trip_claim_work', 'trips_queue_whatsapp_lists', 'trip_message_data'].includes(f)),
    ['trips_apply_deadlines', 'trip_claim_work', 'trip_claim_work', 'trips_queue_whatsapp_lists', 'trip_message_data']);
  assertEquals(s.emails[0].attachments?.[0].filename, 'RE-1.pdf');
  assertEquals(s.finished, [{ p_id: 'm', p_ok: true, p_error: null }]);
});

Deno.test('Bexio down: emails without an invoice still leave, the confirmation waits', async () => {
  const s = setup({ bexioDown: true, messages: [message(), message({ id: 'n', kind: 'registered' })] });
  const body = await (await s.run()).json();
  assertEquals([body.ok, body.sent, body.failed], [false, 1, 1]);
  assertEquals(s.finished, [{ p_id: 'm', p_ok: false, p_error: 'bexio_unavailable' }, { p_id: 'n', p_ok: true, p_error: null }]);
});

Deno.test('WhatsApp list goes to the academy; a client without email is not guessed', async () => {
  const s = setup({ messages: [message({ kind: 'whatsapp_list', audience: 'academy', to: null }), message({ id: 'n', kind: 'registered', to: null })] });
  await s.run();
  assertEquals(s.emails.map((e) => e.to), ['academy@example.test']);
  assertEquals(s.finished[1].p_error, 'no_recipient');
});

Deno.test('a failed send is kept for later and logs hold no personal data', async () => {
  const s = setup({ sendFails: true, messages: [message()] });
  await s.run();
  assertEquals(s.finished, [{ p_id: 'm', p_ok: false, p_error: 'send_failed' }]);
  assertEquals(/example\.test|Ana|\+41/.test(s.logs.join()), false);
});
