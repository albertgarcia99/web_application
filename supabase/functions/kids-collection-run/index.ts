/**
 * kids-collection-run — production wiring (feature 013).
 * Deploy with verify_jwt off, like bexio-reconcile and membership-collection-run:
 * the daily pg_cron job (0031) sends x-scheduler-secret and no user JWT.
 */

import { createPostgrestKidsInvoiceRepo } from '../_shared/billing/financial-service.ts';
import { schedulerAuthorized } from '../_shared/billing/membership-store.ts';
import { sendTransactionalEmail } from '../_shared/billing/mailer.ts';
import { kidsNotifierDeps, loadBexio } from '../_shared/kids/billing-wiring.ts';
import { DEFAULT_ACADEMY_EMAIL, deliverRegistration } from '../_shared/kids/registration-delivery.ts';
import { createKidsDb } from '../_shared/kids/rest.ts';
import { createKidsCollectionHandler } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ACADEMY_EMAIL = (Deno.env.get('KIDS_REGISTRATION_EMAIL') ?? '').trim() || DEFAULT_ACADEMY_EMAIL;

const db = createKidsDb(SUPABASE_URL, SERVICE_ROLE_KEY);
const log = (event: Record<string, unknown>) =>
  console.log(JSON.stringify({ component: 'kids-collection-run', ...event }));
const kidsRepo = createPostgrestKidsInvoiceRepo(SUPABASE_URL, SERVICE_ROLE_KEY);

const handler = createKidsCollectionHandler({
  authorize: (secret) => schedulerAuthorized(secret),
  db,
  now: () => new Date(),
  deliverRegistration: (id) =>
    deliverRegistration({ db, sendEmail: (input) => sendTransactionalEmail(input), academyEmail: ACADEMY_EMAIL, log }, id),
  notifier: async () => {
    const { provider, config } = await loadBexio(SUPABASE_URL, SERVICE_ROLE_KEY);
    return kidsNotifierDeps({ db, provider, config, supabaseUrl: SUPABASE_URL, serviceRoleKey: SERVICE_ROLE_KEY, log });
  },
  loadEnrolment: (id) => kidsRepo.getKidsEnrolment(id),
  log,
});

Deno.serve(handler);
