/**
 * kids-admin — Admin-only Edge Function (spec 013, contracts/backend.md §5).
 * The handler lives in handler.ts so it can be tested without network.
 */

import { CORS, createKidsDb } from '../_shared/kids/rest.ts';
import { createKidsAdminHandler } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const db = createKidsDb(SUPABASE_URL, SERVICE_ROLE_KEY);
const log = (event: Record<string, unknown>) => console.log(JSON.stringify({ component: 'kids-admin', ...event }));

const handler = createKidsAdminHandler({
  db,
  log,
});

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  return await handler(req);
});
