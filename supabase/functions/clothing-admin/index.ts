/**
 * clothing-admin — Admin-only Edge Function (spec 017).
 * The handler lives in handler.ts so it can be tested without network.
 */

import { CORS, createKidsDb } from '../_shared/kids/rest.ts';
import { loadBexio, sendKidsEmail } from '../_shared/kids/billing-wiring.ts';
import { sendResendBatch } from '../_shared/billing/mailer.ts';
import { createPostgrestClothingRepo, issueClothingInvoiceAndNotify } from '../_shared/billing/clothing-billing.ts';
import { createClothingAdminHandler } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const db = createKidsDb(SUPABASE_URL, SERVICE_ROLE_KEY);
const log = (event: Record<string, unknown>) => console.log(JSON.stringify({ component: 'clothing-admin', ...event }));

let bexio: Awaited<ReturnType<typeof loadBexio>> | null = null;

const handler = createClothingAdminHandler({
  db,
  log,
  sendBatch: (inputs) => sendResendBatch(inputs),
  issueInvoiceAndNotify: async (billId) => {
    bexio ??= await loadBexio(SUPABASE_URL, SERVICE_ROLE_KEY);
    return await issueClothingInvoiceAndNotify({
      provider: bexio.provider,
      config: bexio.config,
      repo: createPostgrestClothingRepo(SUPABASE_URL, SERVICE_ROLE_KEY),
      getPdf: (externalId) => bexio!.provider.getInvoicePdf({ externalId }),
      sendEmail: sendKidsEmail,
      log,
    }, billId);
  },
});

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  return await handler(req);
});
