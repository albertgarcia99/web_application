# Quickstart: 018 Client notifications

## Before production (on the computer)
- `npx eslint . --quiet --ignore-pattern ".claude/**"`, `npx vitest run`, `npx vite build`.
- `deno test --allow-env --allow-net=none` in `supabase/functions`.
- SQL: apply 0001…0040 in the local harness and run `tests/sql/0040_f018_client_notifications.test.sql` (all `true`).

## Production steps (each needs an explicit yes)
1. `supabase migration list`, then a dry run showing only 0040, then apply 0040. Run the read-only assertions.
2. Deploy `activity-reminders --no-verify-jwt`, `client-welcome-email` and `clothing-admin`. Each returns 401 without auth.

## Scenarios in the Vercel preview
1. **Calendar (US2):** My Payments → on an upcoming camp registration or lesson booking with a time, tap "Add to my calendar" → "Calendar file". The phone offers to add the event on the right days and times. "Google Calendar" opens Google Calendar with the event filled in. Cancelled or past items show no button.
2. **Clothing notice (US4):** Admin → Clothing with an open round → "Notify clients by email". The confirmation shows the number of clients. Cancel sends nothing. After you confirm, you (as an admin) receive the email too, and the panel shows "Clients notified on …".
3. **Welcome (US3):** create a new account with a new email address, confirm it and sign in. One welcome email arrives in the website language. Signing in again sends nothing. Your own account receives nothing.
4. **Reminder (US1):** after the deploy, the next camp's parents receive a reminder about 24 hours before it starts. To test, book a lesson with a time for the day after tomorrow. The reminder arrives the next day, about 24 hours before the lesson.
