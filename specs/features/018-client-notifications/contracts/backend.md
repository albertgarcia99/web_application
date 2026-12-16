# Backend contracts: 018 Client notifications

## `activity-reminders` (new Edge Function, `verify_jwt` off)
- Caller: pg_cron, header `x-scheduler-secret`. Without the right secret: `401`.
- `POST {}` → `{ due, sent, failed }`.
- For each row from `activity_reminders_due(now)`: `claim_client_email('activity_reminder', subject, recipient)`. If claimed, send the email with an `.ics` attachment, then `mark_client_email_sent`. On failure, `release_client_email`. Log to `notifications_log` (`booking_id` or `camp_registration_id`).

## `client-welcome-email` (new Edge Function, `verify_jwt` on)
- Caller: the signed-in website, `Authorization: Bearer <user JWT>`, body `{ language }`.
- `401` without a user. `{ sent:false, reason:'already' }` if a welcome row exists (also the backfilled `existing` rows). `{ sent:false, reason:'inactive' | 'no_email' }`.
- Otherwise claim, send, mark sent → `{ sent:true }`. On failure, release → `{ sent:false, reason:'send_failed' }`.

## `clothing-admin` (existing; new actions, admin only)
- `{ action:'notice_preview', round_id }` → `{ recipients: n }`.
- `{ action:'notify_round', round_id }` → `{ sent, failed, notified_at }`. `409 round_closed` if the round is closed. Emails go in Resend batches of up to 100 (one email per client, in the client's language); a failed batch releases its claims so the admin can retry.
- `mark_arrived` is unchanged.

## Website
- `set_my_language` RPC: called when a signed-in visitor's website language differs from the last value sent (remembered in localStorage per user).
- `client-welcome-email`: called once per user and browser after sign-in (localStorage flag set when the answer is final).
- My Payments: "Add to my calendar" builds the `.ics` file in the browser (no server call) and a Google Calendar link.
