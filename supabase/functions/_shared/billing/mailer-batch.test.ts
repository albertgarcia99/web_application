/** sendResendBatch (feature 018). Run with: deno test --allow-env --allow-net=none */
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { sendResendBatch } from './mailer.ts';

const one = (to: string) => ({ to, subject: 'S', html: '<p>x</p>' });

Deno.test('posts one batch call with one email per recipient', async () => {
  const calls: { url: string; body: unknown[] }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    return new Response('{"data":[]}', { status: 200 });
  }) as unknown as typeof fetch;
  const r = await sendResendBatch([one('a@example.invalid'), one('b@example.invalid')], { resendKey: 'k' }, fetchFn);
  assertEquals(r.sent, true);
  assertEquals(calls.length, 1);
  assertEquals(calls[0].url, 'https://api.resend.com/emails/batch');
  assertEquals(calls[0].body.length, 2);
  assertEquals((calls[0].body[0] as { to: string[] }).to, ['a@example.invalid']);
});

Deno.test('fails the whole batch on an error response', async () => {
  const fetchFn = (async () => new Response('rate limited', { status: 429 })) as unknown as typeof fetch;
  const r = await sendResendBatch([one('a@example.invalid')], { resendKey: 'k' }, fetchFn);
  assertEquals(r.sent, false);
  assertEquals(r.error, 'rate limited');
});

Deno.test('refuses more than 100 and works without a key as skipped', async () => {
  const many = Array.from({ length: 101 }, (_, i) => one(`${i}@example.invalid`));
  assertEquals((await sendResendBatch(many, { resendKey: 'k' })).error, 'batch_too_large');
  assert((await sendResendBatch([one('a@example.invalid')], { resendKey: null })).skipped);
});
