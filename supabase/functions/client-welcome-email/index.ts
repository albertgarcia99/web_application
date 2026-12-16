/**
 * client-welcome-email — production wiring (feature 018). verify_jwt on.
 */

import { CORS, createKidsDb } from '../_shared/kids/rest.ts';
import { sendKidsEmail } from '../_shared/kids/billing-wiring.ts';
import { createClientWelcomeHandler } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const handler = createClientWelcomeHandler({
  db: createKidsDb(SUPABASE_URL, SERVICE_ROLE_KEY),
  sendEmail: sendKidsEmail,
  log: (event) => console.log(JSON.stringify({ component: 'client-welcome-email', ...event })),
});

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  return await handler(req);
});
