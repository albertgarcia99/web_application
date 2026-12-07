# Tasks: Kids semester enrolment bought from the new website

**Input**: Design documents in `specs/features/013-kids-semester-memberships/` (spec.md, plan.md, research.md, data-model.md, contracts/backend.md, contracts/ui.md, quickstart.md)
**Branch**: `sdd/013-kids-semester-memberships` (from `origin/main`)

**Tests**: included. The constitution and `CLAUDE.md` require `npm run lint`, `npm test`, Deno tests for changed Edge Functions and `tests/sql` assertions for each migration; quickstart.md lists the cases.

**Rules while implementing**
- One commit per finished user story; push only this branch; no merge to `main`.
- Migrations `0030` and `0031` are **written and tested here**; applying them to production needs the person's explicit yes for each one, after `supabase migration list` (production head must be `0029_f108_group_management` of feature 014). The same for each Edge Function deploy.
- Do not touch the files of feature 012, `.cursor/`, CI workflows, skills or the constitution.
- Parent-facing texts in EN, ES, DE, FR, IT.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on unfinished tasks)
- **[Story]**: US1–US7 from spec.md; TB = Track B mounting on `/new`

---

## Phase 1: Setup

- [X] T001 Confirm the branch is rebased on `origin/main` (head includes `0028_f109p2_membership_auto_enrolment.sql`) and that no file under `supabase/migrations/` uses `0030` or `0031`; record the check in `specs/features/013-kids-semester-memberships/tasks.md` notes
- [X] T002 [P] Create empty module `src/lib/kids.js` and test file `src/lib/kids.test.js` with a mocked Supabase client following `src/lib/children.test.js`
- [X] T003 [P] Create folder `supabase/functions/_shared/kids/` with `kids-copy.ts` (empty 5-language text map keyed `EN|ES|DE|FR|IT`, plus `pickLanguage(code)` falling back to `EN`) and `kids-copy.test.ts`

---

## Phase 2: Foundational (blocks every user story)

**Purpose**: the Kids domain in the database, the pricing engine and the calendar. Nothing visible to customers.

- [X] T004 Write `supabase/migrations/0030_f118_kids_semesters.sql` part 1: `groups.program` column (default `adults`, CHECK), tables `kids_semesters`, `kids_semester_closures`, `kids_price_rules` (6 seeded rows from 2026-08-01), `kids_pricing_settings` (one row: 5.00, 10.00, late fee 10.00, 20 days, 30 days) as in data-model.md; RLS: Admin all, signed-in read of open semesters, closures and rules
- [X] T005 In `supabase/migrations/0030_f118_kids_semesters.sql` part 2: tables `kids_registrations`, `kids_registration_children`, `kids_enrolments` (unique live enrolment per child and semester), `kids_enrolment_groups`, `kids_enrolment_events`, with CHECKs for programme, experience, relationship, language, status, reason types; RLS owner-read / Admin-all; no direct parent writes on enrolment tables; `children` delete stays blocked by `ON DELETE RESTRICT`
- [X] T006 In `supabase/migrations/0030_f118_kids_semesters.sql` part 3: private bucket `kids-registrations` with owner-path-or-admin policies copied from the `child-avatars` block of `0016_f125_children_evolution.sql`
- [X] T007 In `supabase/migrations/0030_f118_kids_semesters.sql` part 4: functions `kids_product_allowed`, `kids_semester_calendar`, `kids_semester_weeks`, `kids_quote` (research R4: assigned or estimated weekdays, start week, closures, sibling `pct(k+m)`, half-up rounding to the cent, Club/Academy shares; no free-class deduction)
- [X] T008 In `supabase/migrations/0030_f118_kids_semesters.sql` part 5: seed semesters from spec *Calendar data* — Autumn 2026 `closed`, Spring 2027 `draft`, Autumn 2027 `draft` — with their closures (school holidays as ranges, school-free days as single-day ranges, reason and note "Schule Villmergen Ferienplan 03.08.2026")
- [X] T009 Write `tests/sql/0030_f118_kids_semesters.test.sql`: 17 sessions Mon–Fri for Autumn 2026; 20/22/22/20/19 for Spring 2027; 17/18/18/18/17 for Autumn 2027; 17 × 22.50 = 382.50; estimate ≥ final for all weekday combinations; `padel_school` refuses 90 min and 3 days, `competition_team` accepts them; overlapping closures exclude once; parent A cannot read parent B's rows; export view Admin only
- [X] T010 [P] Add `kids_registration_export` view (Admin only, one row per registration child with all form fields, semester, product, start week, status, weekdays and group names, sessions, total, invoice number, paid state) at the end of `supabase/migrations/0030_f118_kids_semesters.sql` and its assertion in `tests/sql/0030_f118_kids_semesters.test.sql`

**Checkpoint**: `0030` complete and its assertions written. Ask the person for the yes to apply `0030` (explain: new tables, functions, bucket and three draft/closed semesters; additive; undo by a compensating migration; if it fails nothing is half-applied because it runs in one transaction). Apply, then run `tests/sql/0030_f118_kids_semesters.test.sql`.

---

## Phase 3: User Story 6 — The Admin prepares a semester (P1)

**Goal**: Admin creates/reviews semesters, closures and Kids groups, sees sessions per weekday, opens a semester.
**Independent test**: open seeded Spring 2027 → 20/22/22/20/19; create a 60-min Monday Kids group; open the semester.

- [X] T011 [US6] Create Edge Function `supabase/functions/kids-admin/index.ts` with JWT check (`auth.getUser(token)`), Admin check via `profiles.role`, action router, and actions `semester_save`, `closure_save`, `closure_delete`, `group_save` (program `kids`, duration 60 or 90 min) per contracts/backend.md §5
- [X] T012 [P] [US6] Deno tests `supabase/functions/kids-admin/index.test.ts`: 401 without JWT, 403 non-admin, semester status change audited, group with 75-min duration refused
- [X] T013 [P] [US6] Add Admin read helpers to `src/lib/kids.js` (`listSemesters`, `getSemesterCalendar`, `listKidsGroups`, `saveSemester`, `saveClosure`, `deleteClosure`, `saveKidsGroup`) with tests in `src/lib/kids.test.js`
- [X] T014 [US6] Create `src/components/admin/KidsAdminPanel.jsx` with sub-tabs Semesters (list, form, closures as ranges, live sessions-per-weekday preview, Draft/Open/Closed) and Kids groups (list, create, edit, deactivate)
- [X] T015 [US6] Add the **Kids** tab to `src/pages/AdminDashboardPage.jsx` rendering `KidsAdminPanel`
- [X] T016 [US6] Make adult lists ignore Kids groups: filter `program = 'adults'` in `listGroups` of `src/lib/memberships.js` and add a test in `src/lib/memberships.test.js`
- [X] T017 [US6] Run `npm run lint`, `npm test`, Deno tests for `kids-admin`; commit "US6 Kids: semestres y grupos en el Admin"

---

## Phase 4: User Story 1 — Register and buy in one flow (P1) 🎯 MVP

**Goal**: registration form (1–3 children, 5 languages, typed signature) → PDF to academy and parent → step 2 start week, estimate, confirm.
**Independent test**: quickstart scenarios 3, 4 and 7 (components tested here; mounted on `/new` in Phase TB).

- [X] T018 [P] [US1] Fill `supabase/functions/_shared/kids/kids-copy.ts` with the registration PDF labels, conditions text (`kids-2027-spring-v1`: whole-semester commitment, no refund, no cancellation once bought, no 48-hour rule, make-up only with a doctor's certificate in the same semester, group placement by the academy, data use) and the registration emails, in EN, ES, DE, FR, IT
- [X] T019 [P] [US1] Create `supabase/functions/_shared/kids/registration-pdf.ts` building the registration PDF with `pdf-lib@1.17.1` (sections as the paper form: guardian, emergency, each child, photo/video, conditions with ticked boxes, typed name, place, date/time) and `registration-pdf.test.ts` (one and three children, umlauts and accents render)
- [X] T020 [US1] Create Edge Function `supabase/functions/kids-submit-registration/index.ts` per contracts/backend.md §1: validation (required fields, three acceptances, programme → allowed product), ownership of `child_id`, inactive client refused, upsert children, insert registration and children with server `signed_at`, PDF to bucket `kids-registrations/{parent_id}/{registration_id}.pdf`, emails with `sendTransactionalEmail` to `KIDS_REGISTRATION_EMAIL` (fallback `info@agcpadel.com`) and to the parent, timestamps only on success; returns signed PDF URL
- [X] T021 [P] [US1] Deno tests `supabase/functions/kids-submit-registration/index.test.ts`: other parent's child 403, `padel_school` + 90 min 422, missing acceptance 422, email failure still 200 with null timestamps, language `IT` used for PDF and parent email
- [X] T022 [US1] Add to `supabase/migrations/0030_f118_kids_semesters.sql` (before it is applied) RPCs `kids_quote_preview` and `kids_purchase` (SECURITY DEFINER, `auth.uid()` ownership, semester open, start week counting, one live enrolment per child, lock parent's enrolments of the semester, recompute quote, shared `purchase_id`, events `purchased`) and their assertions in `tests/sql/0030_f118_kids_semesters.test.sql` (two together −5 % each; third later −10 % only; amounts from the browser ignored)
- [X] T023 [P] [US1] Add to `src/lib/kids.js`: `allowedProducts(programme)`, `validateRegistration(form)`, `submitRegistration(payload, language)`, `quotePreview`, `purchase`, `listCountingWeeks`; tests in `src/lib/kids.test.js` (programme rules, required fields, age warning)
- [X] T024 [P] [US1] Add form and step-2 texts in five languages to a new file `src/components/kids/kidsCopy.js` (keys matching contracts/ui.md; will be merged into `newContent.js` in Phase TB)
- [X] T025 [US1] Create `src/components/kids/KidsRegistrationForm.jsx` per contracts/ui.md step 1 (guardian, emergency, up to three children with "Add a sibling", saved-child picker, programme-dependent duration/days, preferred days, medical yes/no + details, photo yes/no, conditions text, three boxes, typed name and place; language prop)
- [X] T026 [US1] Create `src/components/kids/KidsPurchaseStep.jsx` per contracts/ui.md step 2 (open semesters, start week per child, summary from `quotePreview`, rules box, confirm with `purchase`)
- [X] T027 [US1] Create `src/components/kids/KidsRegisterFlow.jsx` chaining step 1 → success with PDF link → **Next** → step 2, resumable from the profile for registered children
- [X] T028 [US1] Run `npm run lint`, `npm test`, Deno tests for `kids-submit-registration` and `_shared/kids`; commit "US1 Kids: formulario de inscripción y compra"

---

## Phase 5: User Story 2 — The academy assigns group and days (P1)

**Goal**: Admin assigns N Kids groups on N weekdays of the right duration, can change programme/duration; parent told.
**Independent test**: assign a 90-min Tuesday and Thursday group to "90 min, 2 days"; profile data returns groups, days, times.

- [X] T029 [US2] Add `kids_admin_assign` (service role) to `supabase/migrations/0030_f118_kids_semesters.sql` if not yet applied, otherwise to `supabase/migrations/0031_f118_kids_billing.sql`: N active Kids groups, distinct weekdays, matching duration, final `kids_quote` with real weekdays, status `waiting_payment`, events `assigned`; plus assertions in the matching `tests/sql/` file
- [X] T030 [US2] Add actions `assign`, `reassign`, `change_product` (FR-005a check; recompute before invoice only), `adjust`, `cancel` to `supabase/functions/kids-admin/index.ts`; `assign` calls the invoice step from Phase 6 when it exists (until then it stops at `waiting_payment`)
- [X] T031 [P] [US2] Deno tests in `supabase/functions/kids-admin/index.test.ts`: wrong duration refused, two groups same weekday refused, change_product after invoice does not change amount, cancel after invoice refused unless invoice cancelled
- [X] T032 [US2] Add the Enrolments sub-tab to `src/components/admin/KidsAdminPanel.jsx` (filters, columns of contracts/ui.md, Assign dialog with final price preview, Change product, Reassign, Adjust, Cancel; medical details only in the detail view) and helpers in `src/lib/kids.js`
- [X] T033 [US2] Run lint, tests, Deno tests; commit "US2 Kids: asignar grupos y días"

---

## Phase 6: User Story 3 — Invoice, reminder, late fee, activation (P1)

**Goal**: invoice at assignment (to billing address if given), reminder day 20, one late fee day 30, activation on full payment.
**Independent test**: quickstart scenarios 6–9.

- [X] T034 [US3] Write `supabase/migrations/0031_f118_kids_billing.sql`: `kids_enrolment_id` on `billing_documents` (not unique), `billing_operations`, `billing_events`, `notifications_log`; extend `billing_documents_exactly_one_subject_check`, the `notifications_log` and `billing_events` subject checks, and `billing_operations_kind_check` (add `kids_invoice_issue`, `kids_late_fee_issue`) keeping every existing value from `0025`; owner-read policy for Kids documents; `activate_kids_enrolment(enrolment_id, now)` (once, audited); `kids_collection_due(now)`; `pg_cron` job `kids-collection-run` daily `0 7 * * *` with header `x-scheduler-secret` from `public.billing_get_secret('bexio_scheduler_secret')` as in `0025`
- [X] T035 [US3] Write `tests/sql/0031_f118_kids_billing.test.sql`: existing booking, camp and membership documents still valid; a document with two subjects refused; activation idempotent; due list returns day-20 and day-30 cases only once
- [X] T036 [P] [US3] Create `supabase/functions/_shared/billing/kids-mapper.ts` and `kids-mapper.test.ts` per contracts/backend.md §6 (session line, sibling line, adjustment line, late-fee line, texts in the registration language, total equals `total_amount`)
- [X] T037 [US3] Add `issueInvoiceForKidsEnrolment` and `issueKidsLateFee` to `supabase/functions/_shared/billing/financial-service.ts` (idempotency keys, API references, operation kinds, retry like camps, billing-address contact created once and stored in `kids_registrations.billing_contact_external_id`) with tests in `supabase/functions/_shared/billing/financial-service.kids.test.ts`
- [X] T038 [US3] Add the `kids_enrolment_id` branch and the `kids_invoice_issue` / `kids_late_fee_issue` retry branches to `supabase/functions/_shared/billing/reconciliation-service.ts`, only the semester invoice activates; wire `activate_kids_enrolment` in `supabase/functions/bexio-reconcile/index.ts`; tests in `supabase/functions/_shared/billing/reconciliation-kids.test.ts` (paid activates once, partial/cancelled/credited do not, fee invoice paid does not activate)
- [X] T039 [P] [US3] Add Kids emails to `supabase/functions/_shared/billing/mailer.ts` using `_shared/kids/kids-copy.ts` (days assigned + invoice, reminder, late fee), five languages, with tests in `supabase/functions/_shared/billing/mailer.test.ts`
- [X] T040 [US3] Make `assign` in `supabase/functions/kids-admin/index.ts` issue the invoice and send the "days assigned" email with the invoice PDF; add `retry_invoice`
- [X] T041 [US3] Create scheduled Edge Function `supabase/functions/kids-collection-run/index.ts` per contracts/backend.md §8 (scheduler secret, retries, day-20 reminder, day-30 late fee, idempotent) and `index.test.ts` (day 19 nothing, day 20 one reminder, day 30 one fee, re-run nothing, paid nothing, missed day catches up once)
- [X] T042 [US3] Show invoice, reminder and late-fee state in the Enrolments sub-tab of `src/components/admin/KidsAdminPanel.jsx`
- [X] T043 [US3] Run lint, tests, all Deno tests under `supabase/functions/`; commit "US3 Kids: factura, recordatorio, recargo y activación"

**Checkpoint**: ask the person for the yes to apply `0031` (explain: Kids columns on billing tables and a daily job; additive; the daily job does nothing until an Admin assigns days). Then, one by one with a yes each: deploy `kids-admin`, `kids-submit-registration`, `kids-collection-run`, redeploy `bexio-reconcile` (explain what customers start receiving).

---

## Phase 7: User Story 7 — Registrations, PDFs and spreadsheet (P2)

**Goal**: Admin lists registrations, downloads each PDF and a spreadsheet of all registered children.
**Independent test**: quickstart scenario 5.

- [X] T044 [P] [US7] Add `registration_pdf` action to `supabase/functions/kids-admin/index.ts` (signed URL) with a test in `index.test.ts`
- [X] T045 [P] [US7] Add `buildKidsCsv(rows)` to `src/lib/kids.js` (UTF-8 BOM, `;` separator, quoted fields, header in English and German) and `listRegistrations`, `fetchExportRows(semesterOrYear)`; tests in `src/lib/kids.test.js` (umlauts, semicolons inside text, line breaks)
- [X] T046 [US7] Add the Registrations sub-tab to `src/components/admin/KidsAdminPanel.jsx` (date, parent, children, language, email status, Download PDF, Download spreadsheet for a semester or year)
- [X] T047 [US7] Run lint and tests; commit "US7 Kids: inscripciones, PDF y Excel"

---

## Phase 8: User Story 4 — Children on the parent's profile (P2)

**Goal**: one profile with adult membership and each child's Kids enrolments.
**Independent test**: parent with adult membership + two children sees all three.

- [X] T048 [P] [US4] Add `listMyKidsEnrolments()` and `myRegistrationPdf(registrationId)` to `src/lib/kids.js` with tests
- [X] T049 [US4] Create `src/components/kids/KidsEnrolmentsSection.jsx` per contracts/ui.md (cards per child: semester, programme, product, start week, status, groups with weekday and time, sessions, total, invoice link via existing invoice dialog, registration PDF, reminder/late-fee notes; "Registered — choose start week" resumes `KidsRegisterFlow` at step 2)
- [X] T050 [US4] Run lint and tests; commit "US4 Kids: hijos en el perfil"

---

## Phase 9: User Story 5 — Not continuing next semester (P2)

**Goal**: "Continues next semester" switch; no cancel of the current semester.
**Independent test**: switch off → Admin sees "not continuing"; no cancel button.

- [X] T051 [US5] Add RPC `kids_set_continuation` to the not-yet-applied migration (`0030` or `0031`) with assertions in the matching `tests/sql/` file (own enrolment only; events `not_continuing` / `continuing`)
- [X] T052 [US5] Add the switch, the "cannot cancel" explanation and "Enrol for <next semester>" to `src/components/kids/KidsEnrolmentsSection.jsx`; show the flag in the Admin Enrolments sub-tab
- [X] T053 [US5] Run lint and tests; commit "US5 Kids: no continuar el semestre siguiente"

---

## Phase 10: Track B — mount on the new website (needs `/new` on `main`)

**Prerequisite**: the separate PR "Llevar la web nueva (/new) a main" is merged into `main`; rebase this branch on it.

- [ ] T054 [TB] Merge `src/components/kids/kidsCopy.js` texts into `src/pages/new-frontend/newContent.js` (five languages) and update the Kids page copy: sibling discount, missed sessions without the 48-hour rule, free trial "contact us / WhatsApp" for new children
- [ ] T055 [TB] Add route `/new/kids/register` in `src/App.jsx` with page `src/pages/new-frontend/NewKidsRegisterPage.jsx` (sign-in required, language from `useNewLanguage`, renders `KidsRegisterFlow`)
- [ ] T056 [TB] Add the **Register** button to `src/pages/new-frontend/NewKidsPage.jsx`
- [ ] T057 [TB] Mount `KidsEnrolmentsSection` in `src/pages/new-frontend/NewProfilePage.jsx` and `src/pages/new-frontend/NewChildrenPage.jsx`, next to the adult membership section
- [ ] T058 [TB] Check that `src/pages/new-frontend/NewAdminPage.jsx` shows the Kids tab; check that the current website (`/`) has no Kids purchase
- [ ] T059 [TB] Run lint and tests; commit "Kids en la web nueva"

---

## Phase 11: Polish

- [ ] T060 [P] Update `specs/features/013-kids-semester-memberships/quickstart.md` with anything learned while implementing
- [ ] T061 [P] Add a short note to `docs/sdd-brownfield/project-context.md` listing the Kids tables, functions and Edge Functions
- [ ] T062 Run the RLS / Edge Function checklist of plan.md and tick it in `specs/features/013-kids-semester-memberships/plan.md`
- [ ] T063 Final `npm run lint`, `npm test`, `npm run build`, all Deno tests; push `sdd/013-kids-semester-memberships`; ask the person whether to open the pull request; with the PR open, give the Vercel preview link and quickstart scenarios

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → everything else. `0030` must be applied before Admin screens can be tried on the preview.
- US6 first (semesters must exist to sell). US1 needs Phase 2. US2 needs US1 (enrolments to assign). US3 needs US2. US7 needs US1. US4 needs US1 (better after US3 for invoice states). US5 needs US4. Track B needs US1 + US4 and the separate `/new` PR.
- Everything that goes into `0030` (T022, T029, T051 when possible) must be written before `0030` is applied; once applied, later SQL goes into `0031`.

### Parallel opportunities

- T002, T003 in parallel. T010 with T007–T009.
- US6: T012 and T013 while T011 is written.
- US1: T018, T019, T023, T024 in parallel; then T020, T025, T026.
- US3: T036 and T039 in parallel with T034–T035.
- US7 (T044, T045) in parallel with US2/US3 once US1 is done.

### Parallel example (US1)

```text
T018 kids-copy.ts texts      T019 registration-pdf.ts
T023 src/lib/kids.js rules   T024 kidsCopy.js texts
```

## Implementation Strategy

1. **Before 19 December** (person away 19–27): Phases 1–3 (database + Admin semesters/groups) applied with permission, so spring 2027 and its groups can be prepared; Phases 4–6 written and tested; `0031` and the Edge Functions deployed only with a yes each.
2. **MVP** = US6 + US1 + US2 + US3: parents can register and buy, the academy assigns, invoices go out and are followed up.
3. **Then** US7, US4, US5, and Track B as soon as `/new` is on `main` (target: early January 2027).

## Implementation notes

- 2026-12-07 T001: branch rebased on `origin/main`; head migration is `0028_f109p2_membership_auto_enrolment.sql`; no `0030`/`0031` existed before this feature.
- 2026-12-07 T009/T022/T029/T051: `0030` and its assertions were run against a local throw-away Postgres (PGlite) with stubs for `auth`, `storage`, `profiles`, `children`, `groups` and `billing_documents`: every static check is true and the behaviour block reaches its end. They still have to be run on production after the person's yes to apply `0030`.
- `kids_admin_assign`, `kids_admin_reassign`, `kids_admin_change_product`, `kids_admin_adjust`, `kids_admin_cancel` and `kids_set_continuation` went into `0030` (not yet applied), so `0031` only carries billing.
- `listGroups` now filters `program = 'adults'`: `0030` must be applied before this code reaches `main`.
- 2026-12-07 US1: added service-role RPC `kids_submit_registration(p_parent, p_payload)` to `0030` so children, registration and registration children are saved in one transaction; the Edge Function only validates, calls it, then builds/stores/emails the PDF (`_shared/kids/registration-delivery.ts`, reused by the daily retry).
- `npm run build` skips `vite build` when `tools/generate-llms.js` succeeds (`a || true && b` precedence, existing behaviour); the build was checked with `npx vite build` and placeholder `VITE_` values.
- 2026-12-07 T034/T035: `0031` and its assertions pass in PGlite (with stubs for bookings, camps, memberships, billing operations/events, notifications_log, `cron`, `billing_get_secret`), also when the migration runs twice. `billing_events` has no subject check in any migration, so there is none to extend. `kids_collection_due` also lists `invoice` (days assigned, invoice missing) and `activate` (paid invoice, enrolment not yet active) so the daily job retries from the state itself and does not depend on `billing_operations` rows.
- 2026-12-07 T038: `bexio-reconcile` reads `kids_enrolment_id` from `billing_documents`/`billing_operations`, so it must be redeployed only after `0031` is applied. Without the Kids wiring a pending Kids operation stays pending (it is not marked failed).
- 2026-12-07 T040/T041: invoice emails with a PDF go through Resend, as camp and lesson invoice emails do. `kids-collection-run` must be deployed with verify_jwt off, like `bexio-reconcile`.
- 2026-12-07 T048–T053: US4 and US5 share `KidsEnrolmentsSection.jsx`, so they are one commit. The parent opens Kids invoices through `billing-invoice-document` with a new `kids_document_id` subject (owner of the enrolment or Admin); that function has to be redeployed after `0031`, with its own yes.
- 2026-12-07 Coordination with feature 014 (group management): 014 owns `groups` and migration `0029_f108_group_management.sql` (adds `groups.program` with the same values, locations, ages, the Admin Groups screen). This feature's migrations are now `0030_f118_kids_semesters.sql` and `0031_f118_kids_billing.sql`; `0030` no longer adds `groups.program` and stops without changes if `0029` (014) is not applied. The Kids groups sub-tab and the `group_save` action were removed: Kids groups are created in 014's Groups screen. Production order: 014's `0029`, then `0030`, then `0031`. Still open: counting Kids enrolments in 014's `group_places_taken` (capacity) once 014's function exists.
