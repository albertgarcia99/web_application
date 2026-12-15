/**
 * clothing-admin handler tests (spec 017).
 * Run with: deno test --allow-env --allow-net=none
 */

import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createClothingAdminHandler } from './handler.ts';
import { ADMIN, fakeDb, PARENT, post, sqlError } from '../_shared/kids/fake-db.ts';

const ROUND = '44444444-4444-4444-8444-444444444444';
const BILL = '55555555-5555-4555-8555-555555555555';

function setup(prepare: () => unknown) {
  const db = fakeDb({
    users: { 'admin-token': ADMIN, 'parent-token': PARENT },
    tables: {
      profiles: [
        { id: ADMIN, role: 'admin', is_active: true },
        { id: PARENT, role: 'student', is_active: true },
      ],
    },
    rpc: { clothing_prepare_bills: prepare },
  });
  const issued: string[] = [];
  const handler = createClothingAdminHandler({
    db,
    issueInvoiceAndNotify: (billId) => {
      issued.push(billId);
      return Promise.resolve({ bill_id: billId, client_name: 'Maria', total: 129, issued: true, document_nr: 'RE-1', emailed: true, pending: false });
    },
  });
  return { db, handler, issued };
}

Deno.test('401 without a JWT and 403 for a non-admin', async () => {
  const { handler } = setup(() => []);
  assertEquals((await handler(post({ action: 'mark_arrived', round_id: ROUND }, ''))).status, 401);
  assertEquals((await handler(post({ action: 'mark_arrived', round_id: ROUND }, 'parent-token'))).status, 403);
});

Deno.test('unknown action and a bad round id are refused', async () => {
  const { handler } = setup(() => []);
  assertEquals((await handler(post({ action: 'x' }))).status, 400);
  assertEquals((await handler(post({ action: 'mark_arrived', round_id: 'nope' }))).status, 422);
});

Deno.test('an open round answers 409', async () => {
  const { handler, issued } = setup(() => { throw sqlError('round_open'); });
  const res = await handler(post({ action: 'mark_arrived', round_id: ROUND }));
  assertEquals(res.status, 409);
  assertEquals((await res.json()).error, 'round_open');
  assertEquals(issued.length, 0);
});

Deno.test('mark_arrived issues and emails every bill without an invoice', async () => {
  const { handler, issued } = setup(() => [{ bill_id: BILL, client_id: PARENT, total: 129 }]);
  const res = await handler(post({ action: 'mark_arrived', round_id: ROUND }));
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.issued, 1);
  assertEquals(body.bills[0].document_nr, 'RE-1');
  assertEquals(issued, [BILL]);
});
