# Implementation Plan: 018 Client notifications

**Branch**: `sdd/018-client-notifications` | **Date**: 2026-12-16 | **Spec**: [spec.md](spec.md)

## Summary
Four emails and a button, built on what already exists:
- the scheduler pattern of `kids-collection-run` (pg_cron plus `x-scheduler-secret`);
- the email sender (`sendKidsEmail`, Resend);
- the `KidsDb` REST helper with its fake for tests;
- the clothing admin function from 017.

One migration (`0040`), two new Edge Functions (`activity-reminders`, `client-welcome-email`), two new actions in `clothing-admin`, and website changes on My Payments, Admin → Clothing and the layout (language sync and the welcome call).

## Technical Context
- **Frontend**: React 18 / Vite 7 / JSX, `/new` pages only. The `.ics` file is built in the browser: it is neither a PDF nor a QR code, so the constitution allows it.
- **Backend**: Supabase Postgres (`SECURITY DEFINER` functions for `service_role`), Deno Edge Functions, pg_cron + pg_net.
- **Email**: Resend through `sendKidsEmail`. New: `sendResendBatch` in `_shared/billing/mailer.ts` (Resend `/emails/batch`, at most 100 per call) for the clothing notice.
- **Testing**: Vitest for `src/lib/calendar.js` and the website helpers. Deno tests for the copy, the `.ics` builder and the three handlers, with the fake DB. SQL assertions in `tests/sql/0040_...`.
- **No** Stripe, no new secrets, no TypeScript in `src/`.

## Constitution Check
- **Brownfield, forward-only migration.** Additive columns, a new table and new functions. Nothing is dropped. `0006`, `0007` and `0025` are not touched.
- **Least privilege.** The new table has RLS with no policies and no API grants. Every function is `service_role` only, except `set_my_language` (`authenticated`, own row only).
- **Secrets only in env.** The scheduler reuses the vault secret `bexio_scheduler_secret` that already exists.
- **Admin by `profiles.role`.** Same check as the other `clothing-admin` actions.
- **Production changes need explicit yes.**
  - Migration 0040.
  - Deploying `activity-reminders` (with `--no-verify-jwt`), `client-welcome-email` and `clothing-admin`.
  - Nothing is applied or deployed overnight.

## Project Structure
```
supabase/migrations/0040_f018_client_notifications.sql
tests/sql/0040_f018_client_notifications.test.sql
supabase/functions/_shared/notifications/client-copy.ts (+ test)
supabase/functions/_shared/notifications/ics.ts (+ test)
supabase/functions/_shared/billing/mailer.ts            (sendResendBatch)
supabase/functions/activity-reminders/{handler,index,index.test}.ts
supabase/functions/client-welcome-email/{handler,index,index.test}.ts
supabase/functions/clothing-admin/{handler,index,index.test}.ts   (notice_preview, notify_round)
src/lib/calendar.js (+ test)
src/lib/clientNotifications.js (+ test)          (language sync, welcome call)
src/lib/clothing.js                              (noticePreview, notifyRound)
src/pages/new-frontend/NewPaymentsPage.jsx       (calendar buttons)
src/pages/new-frontend/NewLayout.jsx             (useClientSync)
src/components/admin/ClothingAdminPanel.jsx      (notify button)
src/lib/camps.js                                 (camp_end_date in My Payments select)
src/pages/new-frontend/uiStrings.js              (5 languages)
```

## Delivery order
1. Migration and SQL assertions (local harness).
2. Shared copy, `.ics` and the batch mailer, with Deno tests.
3. US1 `activity-reminders` and the cron job.
4. US2 calendar buttons.
5. US3 welcome email and language sync.
6. US4 clothing notice.
7. Gates, then the pull request.

## Production steps that will need an explicit yes (morning)
1. Apply `0040`. This also creates the hourly `activity-reminders` job; until the function is deployed, the job's calls just return 404.
2. Deploy `activity-reminders` (`--no-verify-jwt`). From then on, reminders go out to clients.
3. Deploy `client-welcome-email`. From then on, new accounts get the welcome email.
4. Deploy `clothing-admin`. Nothing goes out until the admin presses the button.
5. Merge the PR: the website starts calling the new functions.
