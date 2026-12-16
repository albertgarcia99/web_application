/** client-welcome-email handler tests (feature 018). Run with: deno test --allow-env --allow-net=none */
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createClientWelcomeHandler } from './handler.ts';
import { fakeDb, OTHER_PARENT, PARENT, post } from '../_shared/kids/fake-db.ts';
import type { SendEmailInput, SendEmailResult } from '../_shared/billing/mailer.ts';

function setup(opts: { welcomed?: string[]; sendResult?: SendEmailResult; active?: boolean } = {}) {
  const claims = new Set(opts.welcomed ?? []);
  const db = fakeDb({
    users: { 'parent-token': PARENT, 'other-token': OTHER_PARENT },
    tables: {
      profiles: [
        { id: PARENT, email: 'new@example.invalid', first_name: 'Nora', is_active: opts.active ?? true },
        { id: OTHER_PARENT, email: '', first_name: 'X', is_active: true },
      ],
    },
    rpc: {
      claim_client_email: (a) => (claims.has(String(a.p_subject)) ? false : (claims.add(String(a.p_subject)), true)),
      mark_client_email_sent: () => null,
      release_client_email: (a) => { claims.delete(String(a.p_subject)); return null; },
      client_language: () => 'IT',
    },
  });
  const mails: SendEmailInput[] = [];
  const handler = createClientWelcomeHandler({
    db,
    sendEmail: (m) => { mails.push(m); return Promise.resolve(opts.sendResult ?? { sent: true }); },
  });
  return { handler, mails, claims };
}

Deno.test('401 without a JWT', async () => {
  assertEquals((await setup().handler(post({}, ''))).status, 401);
});

Deno.test('a new account gets one welcome email in the website language, only once', async () => {
  const { handler, mails } = setup();
  assertEquals(await (await handler(post({ language: 'es' }, 'parent-token'))).json(), { sent: true });
  assertEquals(mails.length, 1);
  assertEquals(mails[0].to, 'new@example.invalid');
  assertEquals(mails[0].subject, 'Bienvenido/a a AGC Padel Academy');
  assert(mails[0].html.includes('Hola Nora:'));
  assertEquals((await (await handler(post({ language: 'ES' }, 'parent-token'))).json()).reason, 'already');
  assertEquals(mails.length, 1);
});

Deno.test('an existing (backfilled) account gets nothing', async () => {
  const { handler, mails } = setup({ welcomed: [PARENT] });
  assertEquals((await (await handler(post({}, 'parent-token'))).json()).reason, 'already');
  assertEquals(mails.length, 0);
});

Deno.test('without a language it uses the stored one; inactive and no-email accounts get nothing', async () => {
  const s = setup();
  await s.handler(post({}, 'parent-token'));
  assertEquals(s.mails[0].subject, 'Benvenuto/a all’AGC Padel Academy');
  assertEquals((await (await setup({ active: false }).handler(post({}, 'parent-token'))).json()).reason, 'inactive');
  assertEquals((await (await setup().handler(post({}, 'other-token'))).json()).reason, 'no_email');
});

Deno.test('a failed send releases the claim so the next visit retries', async () => {
  const { handler, claims } = setup({ sendResult: { sent: false, error: 'down' } });
  assertEquals((await (await handler(post({}, 'parent-token'))).json()).reason, 'send_failed');
  assertEquals(claims.has(PARENT), false);
});
