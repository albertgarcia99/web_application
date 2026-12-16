# Tasks: 018 Client notifications

**Input**: [spec.md](spec.md), [plan.md](plan.md), [data-model.md](data-model.md), [contracts/backend.md](contracts/backend.md), [quickstart.md](quickstart.md)

## Phase 1: Setup
- [X] T001 Create the folder `specs/features/018-client-notifications` and the branch `sdd/018-client-notifications` from `origin/main`.

## Phase 2: Foundational
- [X] T002 Write migration `supabase/migrations/0040_f018_client_notifications.sql`:
  - `profiles.preferred_language` and `clothing_rounds.notified_at`;
  - the `client_email_deliveries` table, with the welcome backfill;
  - `client_language`, `claim_client_email`, `release_client_email`, `mark_client_email_sent`, `set_my_language`, `activity_reminders_due`, `clothing_round_notice_preview` and `clothing_round_claim_notice`, with their grants;
  - the cron job `activity-reminders`.
- [X] T003 Write the SQL assertions `tests/sql/0040_f018_client_notifications.test.sql` and run them in the local harness on top of 0001–0039.
- [X] T004 [P] Add the email texts in 5 languages (reminder for a lesson and for a camp, welcome, clothing notice) to `supabase/functions/_shared/notifications/client-copy.ts`, with tests.
- [X] T005 [P] Write the `.ics` builder and the Google Calendar link in `supabase/functions/_shared/notifications/ics.ts`, with tests.
- [X] T006 [P] Add `sendResendBatch` to `supabase/functions/_shared/billing/mailer.ts`, with tests.

## Phase 3: US1 Reminder (P1)
- [X] T007 [US1] Write `supabase/functions/activity-reminders/handler.ts` and `index.ts`: scheduler secret, then claim, send with the `.ics` attachment, mark sent or release, and log.
- [X] T008 [US1] Write `supabase/functions/activity-reminders/index.test.ts`: 401, sending, an already claimed item, a send failure that releases the claim, a camp versus a lesson.

## Phase 4: US2 Calendar (P1)
- [X] T009 [P] [US2] Write `src/lib/calendar.js` (`calendarEventForBooking`, `calendarEventForCamp`, `buildIcs`, `googleCalendarUrl`, `downloadIcs`) and `src/lib/calendar.test.js`.
- [X] T010 [US2] Add `camp_end_date` and `camp_schedule_text` to `listParentCampRegistrations` in `src/lib/camps.js`.
- [X] T011 [US2] Add the "Add to my calendar" buttons to the cards in `src/pages/new-frontend/NewPaymentsPage.jsx`.

## Phase 5: US3 Welcome (P2)
- [X] T012 [US3] Write `supabase/functions/client-welcome-email/handler.ts`, `index.ts` and `index.test.ts`.
- [X] T013 [US3] Write `src/lib/clientNotifications.js` (`syncLanguage`, `requestWelcomeEmail`) and its test, and call them from `src/pages/new-frontend/NewLayout.jsx`.

## Phase 6: US4 Clothing notice (P2)
- [X] T014 [US4] Add the `notice_preview` and `notify_round` actions to `supabase/functions/clothing-admin/handler.ts`, wire `index.ts`, and add tests.
- [X] T015 [US4] Add `clothingNoticePreview` and `notifyClothingRound` to `src/lib/clothing.js`; add the button, the confirmation and the "notified on" text to `src/components/admin/ClothingAdminPanel.jsx`.

## Phase 7: Polish
- [X] T016 Add every new text to `src/pages/new-frontend/uiStrings.js` in all 5 languages.
- [X] T017 Run the gates: eslint, vitest, the build, deno test and the SQL assertions. Then push and open the pull request; nothing is applied or deployed.

## Dependencies
- T002 comes before T003, T007, T012 and T014.
- T004, T005 and T006 can run in parallel, and all come before T007, T012 and T014.
- US2 is independent of the backend.
