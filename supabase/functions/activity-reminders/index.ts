/**
 * activity-reminders — production wiring (feature 018).
 * Deploy with verify_jwt off, like kids-collection-run: the hourly pg_cron job
 * (0040) sends x-scheduler-secret and no user JWT. The handler checks it.
 */

import { schedulerAuthorized } from '../_shared/billing/membership-store.ts';
import { sendKidsEmail } from '../_shared/kids/billing-wiring.ts';
import { createKidsDb } from '../_shared/kids/rest.ts';
import { createActivityRemindersHandler } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

Deno.serve(createActivityRemindersHandler({
  authorize: (secret) => schedulerAuthorized(secret),
  db: createKidsDb(SUPABASE_URL, SERVICE_ROLE_KEY),
  sendEmail: sendKidsEmail,
  now: () => new Date(),
  log: (event) => console.log(JSON.stringify({ component: 'activity-reminders', ...event })),
}));
