/**
 * clothing-order-email — order confirmation emails for AGC clothing (feature 017).
 * The handler lives in handler.ts so it can be tested without network.
 */

import { CORS, createKidsDb } from '../_shared/kids/rest.ts';
import { sendKidsEmail } from '../_shared/kids/billing-wiring.ts';
import { createClothingOrderEmailHandler } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const handler = createClothingOrderEmailHandler({
  db: createKidsDb(SUPABASE_URL, SERVICE_ROLE_KEY),
  sendEmail: sendKidsEmail,
  log: (event) => console.log(JSON.stringify({ component: 'clothing-order-email', ...event })),
});

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  return await handler(req);
});
