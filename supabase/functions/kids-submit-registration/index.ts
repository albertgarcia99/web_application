/**
 * kids-submit-registration — parent registration form (spec 013, contracts/backend.md §1).
 * The handler lives in handler.ts so it can be tested without network.
 */

import { sendTransactionalEmail } from '../_shared/billing/mailer.ts';
import { DEFAULT_ACADEMY_EMAIL } from '../_shared/kids/registration-delivery.ts';
import { CORS, createKidsDb } from '../_shared/kids/rest.ts';
import { createSubmitRegistrationHandler } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ACADEMY_EMAIL = (Deno.env.get('KIDS_REGISTRATION_EMAIL') ?? '').trim() || DEFAULT_ACADEMY_EMAIL;

const handler = createSubmitRegistrationHandler({
  db: createKidsDb(SUPABASE_URL, SERVICE_ROLE_KEY),
  sendEmail: (input) => sendTransactionalEmail(input),
  academyEmail: ACADEMY_EMAIL,
  log: (event) => console.log(JSON.stringify({ component: 'kids-submit-registration', ...event })),
});

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  return await handler(req);
});
