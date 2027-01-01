# Tasks: Bookable Trips to La Ràpita

**Input**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/backend.md](./contracts/backend.md), [contracts/ui.md](./contracts/ui.md), [quickstart.md](./quickstart.md)
**Plan approved**: by the owner in chat, 2026-12-31.
**Tests**: included, because the constitution requires written checks for RLS and Edge Functions.

`[P]` = can be done at the same time as its neighbours (different files, no pending dependency).
`0045` and `0046` grow story by story and are applied to production only in Phase 13. One commit per finished story.

## Phase 1: Setup

- [X] T001 Update `sdd/019-trips` from `origin/main`; check that `0045` and `0046` are still free in `supabase/migrations/`; run `npm run lint`, `npm test` and the Deno tests of `supabase/functions/` and note the starting result in `specs/features/019-trips/tasks.md`
- [X] T002 Start a disposable local Postgres in Docker, outside the repo, with stand-ins for `auth`, `cron`, `net` and the vault; apply `supabase/migrations/` up to `0044`. It never connects to production

## Phase 2: Foundational (blocks all stories)

- [X] T003 Write in `supabase/migrations/0045_f019_trips.sql` all tables of data-model.md except the billing columns, with checks, unique keys, indexes, RLS, read policies and revoked direct writes
- [X] T004 Add to `supabase/migrations/0045_f019_trips.sql` the internal helpers: today in Swiss time, trip label, active participant count, message queue with `dedupe_key`, and `trip_wake_worker()` (R-02), which never makes the calling change fail
- [X] T005 Write in `tests/sql/0045_f019_trips.test.sql` the checks for tables, privileges, RLS between two clients, and refused direct writes
- [X] T006 [P] Write `src/lib/trips.js` and `src/lib/trips.test.js`: default dates and times (FR-003, FR-041), age on arrival, phone format, due date, labels, error texts and RPC calls

## Phase 3: User Story 1 — The admin publishes a trip (P1)

**Goal**: create, edit and publish trips. **Independent test**: quickstart 1.

- [X] T007 [US1] Add `trip_admin_list`, `trip_admin_detail`, `trip_admin_save` and `trip_admin_publish` to `supabase/migrations/0045_f019_trips.sql`, with the limits of FR-002 to FR-004 and important changes (R-09)
- [X] T008 [US1] Add the four 2027 drafts and the travel links of the spec to `supabase/migrations/0045_f019_trips.sql`, without duplicating them if it runs again
- [X] T009 [US1] Test in `tests/sql/0045_f019_trips.test.sql`: non-admin refused, publishing without clubs or contact refused, price change keeps old registrations, decision date and minimum limits, drafts unpublished
- [X] T010 [US1] Build `src/components/admin/TripManagementPanel.jsx` and `src/components/admin/trips/TripForm.jsx` (list, form, publish, confirmation of important changes); add the tab in `src/pages/new-frontend/NewAdminPage.jsx`
- [X] T011 [US1] Add the texts to `src/pages/new-frontend/uiStrings.js` in the five languages; lint, tests, commit

## Phase 4: User Story 2 — A visitor finds a trip (P1)

**Goal**: public page with correct information. **Independent test**: quickstart 2.

- [X] T012 [US2] Add `trips_public` and `trip_public` to `supabase/migrations/0045_f019_trips.sql`, and tests in `tests/sql/0045_f019_trips.test.sql`: no personal data, private trips never listed nor opened by slug, labels of the spec
- [X] T013 [P] [US2] Build `src/components/trips/TripCard.jsx`: dates, times, clubs, price, places left, number missing, decision date, label and the advice to wait
- [X] T014 [US2] Rebuild `src/pages/new-frontend/NewTripsPage.jsx`, create `src/pages/new-frontend/NewTripDetailPage.jsx` and add its route in `src/App.jsx`, including the state without trips
- [X] T015 [US2] Replace the trip texts in `src/pages/new-frontend/newContent.js` in five languages: training only, practical questions (FR-033), no CHF 890, 845 or 350
- [X] T016 [US2] Update sections 3, 4, 10 and 11 of `src/pages/new-frontend/newTerms.js` in five languages (FR-029)
- [X] T017 [US2] Write `src/pages/new-frontend/tripsContent.test.js`: five complete languages and none of the old prices or hotel promises in `newContent.js` and `newTerms.js`; commit

## Phase 5: User Story 2b — A client plans the journey (P2)

**Goal**: links to hotels, flights, cars and insurance. **Independent test**: every link opens the right company; hiding one in Admin hides it on the page.

- [X] T018 [US2b] Add `trip_travel_links_public`, `trip_admin_save_link` and `trip_admin_delete_link` to `supabase/migrations/0045_f019_trips.sql`, with tests in `tests/sql/0045_f019_trips.test.sql` (`https://` only, admin only)
- [X] T019 [P] [US2b] Build `src/components/trips/TravelHelp.jsx` (journey order, notice of FR-031, links in a new tab) and use it in `NewTripsPage.jsx`
- [X] T020 [P] [US2b] Build `src/components/admin/trips/TravelLinksEditor.jsx`; add texts to `uiStrings.js`; open every initial link in a browser and correct any that fail; commit

## Phase 6: User Story 3 — A client registers one or more people (P1)

**Goal**: registration without payment. **Independent test**: quickstart 3 and 4.

- [X] T021 [US3] Add `trip_register`, `trip_withdraw` and `trips_mine` to `supabase/migrations/0045_f019_trips.sql` as in contracts/backend.md, including confirmation on reaching the minimum in the same transaction
- [X] T022 [US3] Test in `tests/sql/0045_f019_trips.test.sql`: two people, too many people, repeated submission, repeated person, minor without adult, another parent's child, level required, companions only, price sent by the browser ignored, eighth person confirms, withdrawal before and after confirmation
- [X] T023 [US3] Test two simultaneous sessions for the last place against the local Postgres of T002, and write the result in `specs/features/019-trips/tasks.md`
- [X] T024 [US3] Build `src/components/trips/TripRegistrationForm.jsx` as in contracts/ui.md, and use it in `NewTripDetailPage.jsx`; return to the trip after login
- [X] T025 [US3] Build `src/components/trips/MyTrips.jsx` (people, state, withdraw when allowed) and use it in `src/pages/new-frontend/NewPaymentsPage.jsx`; add texts to `uiStrings.js`; commit

## Phase 7: User Story 4 — The trip is confirmed and invoiced (P1)

**Goal**: one invoice and one email per registration. **Independent test**: quickstart 5 and 7.

- [X] T026 [US4] Write in `supabase/migrations/0046_f019_trip_billing.sql` the billing columns, extended check and policy, all worker RPCs of contracts/backend.md with leases (deadlines and refunds come in T036), `trip_admin_confirm`, and the 15-minute schedule
- [X] T027 [US4] Write `tests/sql/0046_f019_trip_billing.test.sql`: existing documents still valid, other client refused, two workers cannot take the same work, worker RPCs closed to clients, manual confirmation
- [X] T028 [P] [US4] Write `supabase/functions/_shared/trips/trip-copy.ts` and `trip-copy.test.ts`: all client and academy emails and invoice texts, five languages, escaped content
- [X] T029 [P] [US4] Write `supabase/functions/_shared/billing/trip-billing.ts` and `trip-billing.test.ts`: issue once, find by reference, due date (R-05), fee after 3 days with a fresh check in Bexio (R-06), Bexio down
- [X] T030 [US4] Write `supabase/functions/trip-run/index.ts`, `handler.ts` and `index.test.ts`: 401 without the secret, steps in order, emails still sent when Bexio is down, retries limited, no personal data in logs
- [X] T031 [US4] Add the trip branch to `supabase/functions/_shared/billing/reconciliation-service.ts` and `supabase/functions/bexio-reconcile/index.ts`, with a new test `reconciliation-trips.test.ts`; existing tests stay unchanged
- [X] T032 [US4] Accept `trip_document_id` in `supabase/functions/billing-invoice-document/index.ts` (owner or admin), `src/lib/billing.js` with its test, and `src/pages/new-frontend/NewInvoiceDialog.jsx`
- [X] T033 [US4] Show invoice, due date, payment state and fee in `src/components/trips/MyTrips.jsx`; add confirm by hand and invoice errors to `TripManagementPanel.jsx`; commit

## Phase 8: User Story 4b — WhatsApp list and club (P2)

**Goal**: the owner gets the agreed numbers and confirms the club. **Independent test**: quickstart 6.

- [X] T034 [US4b] Add the WhatsApp messages (all invoiced, later registrations) and `trip_admin_set_club` with its proposal to `supabase/migrations/0046_f019_trip_billing.sql`, with tests in `tests/sql/0046_f019_trip_billing.test.sql`: no consent, repeated number, minor's adult, 8 and 9 people
- [X] T035 [US4b] Build `src/components/admin/trips/TripWhatsAppAndClub.jsx` (copy button, confirm club); check the two messages in `trip-run/index.test.ts`; commit

## Phase 9: User Story 5 — A trip that misses the minimum is cancelled (P1)

**Goal**: automatic cancellation and clear refunds. **Independent test**: quickstart 10, and tests with fixed dates.

- [X] T036 [US5] Add `trips_apply_deadlines`, `trip_admin_cancel`, `trip_record_received` and `trip_admin_refund_done` to `supabase/migrations/0046_f019_trip_billing.sql`
- [X] T037 [US5] Test in `tests/sql/0046_f019_trip_billing.test.sql`: 7-day warning once, end of the decision date in Swiss time, 7 people cancelled, confirmed trip untouched, no invoice on a cancelled trip, refund once
- [X] T038 [US5] Add cancelling unpaid invoices and recording received amounts to `supabase/functions/_shared/billing/trip-billing.ts` and `trip-run/handler.ts`, with tests for unpaid, paid, partly paid and paid after cancellation
- [X] T039 [US5] Build `src/components/admin/trips/TripRefunds.jsx` and the cancel confirmation in `TripManagementPanel.jsx`; commit

## Phase 10: User Story 6 — The admin manages participants (P2)

**Goal**: levels, changes of person and export. **Independent test**: quickstart 8 and 9.

- [X] T040 [US6] Add `trip_admin_replace_participant`, `trip_admin_cancel_participant` and `trip_admin_weather_refund` to `supabase/migrations/0046_f019_trip_billing.sql`, with tests of same price, same checks as registering, released place and refund amounts
- [X] T041 [US6] Add the replaced invoice (`v2`, R-07) to `supabase/functions/_shared/billing/trip-billing.ts`, with tests that only one valid invoice remains
- [X] T042 [US6] Build `src/components/admin/trips/TripParticipants.jsx`: sort by level, payment state, replace, cancel, bad weather; CSV export in `src/lib/trips.js`, with a test that it has no health information and that no cell can run as a formula; commit

## Phase 11: User Story 7 — A closed group asks for other dates (P2)

**Goal**: requests and private trips. **Independent test**: quickstart 11.

- [X] T043 [US7] Add `trip_request_dates`, `trip_admin_requests` and `trip_admin_answer_request` to `supabase/migrations/0045_f019_trips.sql`, with tests of limits, trap field, admin only, and private trip required to accept
- [X] T044 [P] [US7] Build `src/components/trips/DateRequestForm.jsx` and use it in `NewTripsPage.jsx`
- [X] T045 [P] [US7] Build `src/components/admin/trips/TripRequests.jsx` and the private link with copy button in `TripManagementPanel.jsx`; add texts to `uiStrings.js`; commit

## Phase 12: Final checks

- [X] T046 Apply `0001`–`0046` again on an empty local Postgres and run `tests/sql/0045_f019_trips.test.sql` and `tests/sql/0046_f019_trip_billing.test.sql`
- [X] T047 Run `npm run lint`, `npm test`, `npm run build` and all Deno tests of `supabase/functions/`
- [X] T048 Go through the RLS checklist of `specs/features/019-trips/plan.md` and every FR of `spec.md`; mark what is proven by a test and correct what is missing
- [X] T049 Give the owner the result and ask whether to push the branch and open the pull request in `origin`

### Results (2026-12-31, on the computer only)

- Starting point: lint clean; Vitest 287 passed, 2 skipped; Deno 259 passed.
- End: lint clean; Vitest 308 passed, 2 skipped; Deno 285 passed; `vite build` works (with placeholder Supabase values: this computer has no `.env`, and `npm run build` on Windows stops after `generate-llms.js` without running Vite, so Vite was run directly).
- `0001`-`0046` apply on an empty local Postgres 15 stand-in, and all assertions of `0045` and `0046` are true. The stand-in is not the real Supabase.
- Last place, 6 clients at the same time: 1 registration, 5 `not_enough_places`. Three workers at the same time: one took the invoice work.
- Travel links: all 16 addresses answer. Hostal Agusti, SWISS, Vueling, Sixt and Allianz Travel block automatic checks (403), so a person should open them once.
- Not tested automatically: that `billing-invoice-document` refuses another client's trip invoice (the function has no tests; checked by reading). The screens were checked in a browser at phone and desktop size with invented data; not on a real phone, nor with the real database (T055).

## Phase 13: Production (each task needs its own yes from the owner)

- [X] T050 Check `supabase migration list`, explain and apply `supabase/migrations/0045_f019_trips.sql`; run its assertions (applied 2027-01-01 with the owner's yes as version 20270101153000; the 6 static checks are true in production, read-only; the behaviour block was not run there because it edits two real profiles before rolling back: it passed on local Postgres)
- [X] T051 Explain and apply `supabase/migrations/0046_f019_trip_billing.sql`; run its assertions (applied 2027-01-01 with the owner's yes as version 20270101170000; the 6 static checks are true in production, read-only, and the 182 billing documents are unchanged; the behaviour block was not run there, for the same reason as T050)
- [X] T052 Explain and deploy `supabase/functions/bexio-reconcile/`; check its next run (deployed 2027-01-01 from this branch with the owner's yes; answers 401 without the secret and the live source equals the branch; its 18:00 UTC scheduled run answered 200: 55 checked, 0 failed operations)
- [X] T053 Explain and deploy `supabase/functions/billing-invoice-document/`; check that an existing invoice still opens (deployed 2027-01-01 from this branch with the owner's yes; answers 401 without a session and the live source equals the branch; the owner checked an existing invoice on 2027-01-01 and reported everything fine)
- [X] T054 Explain and deploy `supabase/functions/trip-run/` with `--no-verify-jwt`; check 401 without the secret and one scheduled run without work (deployed 2027-01-01 from this branch with the owner's yes; 401 without the secret; the 15:45 UTC scheduled run answered 200 with nothing worked or sent)
- [ ] T055 The owner follows `specs/features/019-trips/quickstart.md` in the Vercel preview with the private test trip, and cancels it at the end (2027-01-01, private trip "test", real database: registration, confirmation at 2 people, invoices RE-00242 and RE-00243, emails, WhatsApp list and cancellation worked; both invoices are cancelled in our records. Both registrations came from one account. Not tried with real data: scenarios 4, 8, 9 and 11, a second account, and the companion)
- [ ] T056 The owner decides on the merge to `main`, and publishes each trip only after the clubs and the adviser have confirmed

## Dependencies

```mermaid
flowchart LR
  F[Setup and base] --> US1 --> US2 --> US3 --> US4
  US2 --> US2b
  US2 --> US7
  US4 --> US4b
  US4 --> US5 --> US6
  US4b --> C[Checks]
  US6 --> C
  US2b --> C
  US7 --> C
  C --> P[Production]
```

- Tasks on the same migration or test file run one after another.
- In parallel: T005 and T006 after T004; T013 beside T012; T019 and T020 after T018; T028 and T029 after T026; T044 and T045 after T043.

## Strategy

The first version that can be used is US1 to US5 (all P1): without the automatic cancellation, no trip should be opened. US2b, US4b, US6 and US7 complete it. The owner approved the whole scope, so everything goes in one pull request.
