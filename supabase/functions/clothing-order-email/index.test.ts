/**
 * clothing-order-email handler tests (feature 017).
 * Run with: deno test --allow-env --allow-net=none
 */

import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createClothingOrderEmailHandler } from './handler.ts';
import { ADMIN, fakeDb, OTHER_PARENT, PARENT, post } from '../_shared/kids/fake-db.ts';
import type { SendEmailInput } from '../_shared/billing/mailer.ts';
import type { OrderForEmail } from '../_shared/clothing/order-email.ts';

const ORDER = '44444444-4444-4444-8444-444444444444';

function order(overrides: Partial<OrderForEmail> = {}): OrderForEmail {
  return {
    id: ORDER,
    round_name: 'Dezember 26',
    client_id: PARENT,
    status: 'ordered',
    state: 'ordered',
    total: '280.00',
    language: 'ES',
    client_email: 'maria@example.invalid',
    client_first_name: 'Maria',
    client_name: 'Maria Test',
    lines: [
      {
        kind: 'pack', cut: 'women', recipient_name: 'Maria Test', unit_price: '129.00',
        items: [
          { slot: 'top', garment: 'tanktop', size: 'M' },
          { slot: 'hoodie', garment: 'hoodie', size: 'M' },
          { slot: 'bottom_long', garment: 'leggings', size: 'S' },
          { slot: 'bottom_short', garment: 'skirt', size: 'M' },
        ],
      },
      {
        kind: 'pack', cut: 'girls', recipient_name: 'Lia Test', unit_price: '109.00',
        items: [{ slot: 'top', garment: 'tshirt', size: '10' }],
      },
      {
        kind: 'single', cut: 'men', recipient_name: 'Maria Test', unit_price: '42.00',
        items: [{ slot: 'hoodie', garment: 'hoodie', size: 'L' }],
      },
    ],
    ...overrides,
  };
}

function setup(current: OrderForEmail | null, logs: Record<string, unknown>[] = []) {
  const db = fakeDb({
    users: { 'admin-token': ADMIN, 'parent-token': PARENT, 'other-token': OTHER_PARENT },
    tables: {
      profiles: [
        { id: ADMIN, role: 'admin', is_active: true },
        { id: PARENT, role: 'student', is_active: true },
        { id: OTHER_PARENT, role: 'student', is_active: true },
      ],
      notifications_log: logs,
    },
    rpc: { clothing_order_for_email: () => current },
  });
  const mails: SendEmailInput[] = [];
  const handler = createClothingOrderEmailHandler({
    db,
    sendEmail: (m) => { mails.push(m); return Promise.resolve({ sent: true }); },
  });
  return { db, handler, mails };
}

Deno.test('401 without a JWT, 422 without an order id, 404 for an unknown order', async () => {
  assertEquals((await setup(order()).handler(post({ order_id: ORDER }, ''))).status, 401);
  assertEquals((await setup(order()).handler(post({}, 'parent-token'))).status, 422);
  assertEquals((await setup(null).handler(post({ order_id: ORDER }, 'parent-token'))).status, 404);
});

Deno.test('another client cannot trigger the email', async () => {
  const { handler, mails } = setup(order());
  assertEquals((await handler(post({ order_id: ORDER }, 'other-token'))).status, 403);
  assertEquals(mails.length, 0);
});

Deno.test('first save sends "order received" in the order language, with lines and total', async () => {
  const { handler, mails, db } = setup(order());
  const res = await handler(post({ order_id: ORDER }, 'parent-token'));
  assertEquals(res.status, 200);
  assertEquals((await res.json()).kind, 'placed');
  assertEquals(mails.length, 1);
  assertEquals(mails[0].to, 'maria@example.invalid');
  assertEquals(mails[0].subject, 'Hemos recibido tu pedido de ropa AGC – Dezember 26');
  assert(mails[0].html.includes('Pack Mujer – Maria Test: Camiseta de tirantes M'));
  assert(mails[0].html.includes('Pack Niña – Lia Test: Camiseta 10 a.'));
  assert(mails[0].html.includes('Pieza suelta Hombre'));
  assert(mails[0].html.includes('CHF 280.00'));
  assert(mails[0].html.includes('factura'));
  assertEquals(db.tables.notifications_log.length, 1);
  assertEquals(db.tables.notifications_log[0].clothing_order_id, ORDER);
  assertEquals(db.tables.notifications_log[0].status, 'sent');
});

Deno.test('a later save sends "order changed"; the Admin may trigger it for a client', async () => {
  const { handler, mails } = setup(order({ language: 'DE' }), [
    { clothing_order_id: ORDER, status: 'sent', message_subject: 'x' },
  ]);
  const res = await handler(post({ order_id: ORDER }, 'admin-token'));
  assertEquals((await res.json()).kind, 'updated');
  assertEquals(mails[0].subject, 'Deine AGC Kleiderbestellung wurde geändert – Dezember 26');
});

Deno.test('cancel sends one short email, and only once', async () => {
  const { handler, mails } = setup(order({ status: 'cancelled', state: 'cancelled', language: 'FR' }));
  await handler(post({ order_id: ORDER }, 'parent-token'));
  await handler(post({ order_id: ORDER }, 'parent-token'));
  assertEquals(mails.length, 1);
  assertEquals(mails[0].subject, 'Ta commande de vêtements AGC a été annulée – Dezember 26');
  assert(!mails[0].html.includes('CHF'));
});

Deno.test('no email once invoiced, or without an email address', async () => {
  const a = setup(order({ state: 'invoiced' }));
  assertEquals((await (await a.handler(post({ order_id: ORDER }, 'parent-token'))).json()).reason, 'not_open');
  const b = setup(order({ client_email: null }));
  assertEquals((await (await b.handler(post({ order_id: ORDER }, 'parent-token'))).json()).reason, 'no_email');
  assertEquals(a.mails.length + b.mails.length, 0);
});
