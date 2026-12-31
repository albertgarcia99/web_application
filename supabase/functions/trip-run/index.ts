/**
 * trip-run — production wiring (feature 019).
 * Deploy with verify_jwt off, like activity-reminders: pg_cron and the database
 * (0045, 0046) send x-scheduler-secret and no user JWT. The handler checks it.
 */

import { schedulerAuthorized } from '../_shared/billing/membership-store.ts';
import { loadBexio, sendKidsEmail } from '../_shared/kids/billing-wiring.ts';
import { DEFAULT_ACADEMY_EMAIL } from '../_shared/kids/registration-delivery.ts';
import { createKidsDb } from '../_shared/kids/rest.ts';
import { createTripRunHandler } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

Deno.serve(createTripRunHandler({
  authorize: (secret) => schedulerAuthorized(secret),
  db: createKidsDb(SUPABASE_URL, SERVICE_ROLE_KEY),
  loadBexio: () => loadBexio(SUPABASE_URL, SERVICE_ROLE_KEY),
  sendEmail: sendKidsEmail,
  academyEmail: (Deno.env.get('KIDS_REGISTRATION_EMAIL') ?? '').trim() || DEFAULT_ACADEMY_EMAIL,
  now: () => new Date(),
  log: (event) => console.log(JSON.stringify({ component: 'trip-run', ...event })),
}));
