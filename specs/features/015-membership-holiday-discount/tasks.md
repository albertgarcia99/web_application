---
description: "Task list for 015 — holiday discount on the monthly adult membership invoice"
---

# Tasks: Holiday discount on the monthly adult membership invoice

**Input**: Design documents from `specs/features/015-membership-holiday-discount/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Included. The project quality gate (constitution, CLAUDE.md "Verificación") requires lint + Vitest + Deno + `tests/sql` assertions, and [research.md R10](./research.md) lists them.

**Organization**: Grouped by user story. Commit once per finished user story (CLAUDE.md "Git"). Work happens in the worktree `C:\Users\alber\wt-015-holiday-discount` on branch `sdd/015-membership-holiday-discount` (cut from `origin/main`).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1, US2, US3 from [spec.md](./spec.md)

---

## Phase 1: Setup

**Purpose**: Baseline and documents.

- [X] T001 Run `npm ci`, `npm run lint -- --ignore-pattern ".claude/**"`, `npm test` and `deno test --allow-env --allow-net=none` (from `supabase/functions/`) in the worktree to record a green baseline before any change; note any pre-existing failure in this file under "Notes"
- [X] T002 Commit the SDD documents (`specs/features/015-membership-holiday-discount/**`, `.specify/feature.json`, the hook-managed block in `CLAUDE.md` and `.cursor/rules/specify-rules.mdc`) as "015: spec, plan y tareas del descuento por festivos"

---

## Phase 2: Foundational (blocks US1 and US2)

**Purpose**: The no-class days table that both the discount (US1) and the Admin screen (US2) use. Committed together with US1.

- [X] T003 Create `supabase/migrations/0033_f117_membership_holiday_discount.sql` with the header comment block in the style of `0028` (feature, issue #22 F1.17, "not applied until an explicit user request", "confirm 0033 is still free with `supabase migration list`") and section 1: `CREATE TABLE public.adult_no_class_days` exactly as [data-model.md](./data-model.md) (columns, CHECKs: `ends_on >= starts_on`, `ends_on - starts_on <= 92`, reason in `public_holiday|academy_holiday|other`, `char_length(note) <= 200`), index on `(starts_on, ends_on)`, RLS enabled, four policies `adult_no_class_days_admin_select|insert|update|delete` `TO authenticated` using `public.is_admin()`, `GRANT SELECT, INSERT, UPDATE, DELETE … TO authenticated`, `GRANT ALL … TO service_role`
- [X] T004 In the same migration, section 2: seed the 2027 rows of [research.md R5](./research.md) with `INSERT … SELECT … WHERE NOT EXISTS (SELECT 1 FROM public.adult_no_class_days WHERE starts_on = v.d)`: 2027-01-01 Neujahr, 2027-01-02 Berchtoldstag (`academy_holiday`, note "Berchtoldstag – closed by the academy, not an official holiday in Bezirk Bremgarten"), 2027-03-26 Karfreitag, 2027-03-29 Ostermontag (`academy_holiday`), 2027-05-06 Auffahrt, 2027-05-17 Pfingstmontag (`academy_holiday`), 2027-08-01 Bundesfeiertag, 2027-12-24 Heiligabend (`academy_holiday`), 2027-12-25 Weihnachten, 2027-12-26 Stephanstag, 2027-12-31 Silvester (`academy_holiday`) — list changed by the product owner on 2026-12-08; `starts_on = ends_on`, reason `public_holiday` unless stated, `created_by` NULL
- [X] T005 In the same migration, section 3 (after the seed): `public.guard_adult_no_class_day()` (`plpgsql`, `SET search_path = ''`) computing `first_open := (date_trunc('month', timezone('Europe/Zurich', now())) + interval '1 month')::date`; on INSERT check `NEW.starts_on`, on UPDATE check `OLD.starts_on` and `NEW.starts_on`, on DELETE check `OLD.starts_on`; if any is `< first_open` → `RAISE EXCEPTION 'month_already_invoiced' USING ERRCODE = 'P0001'`; on UPDATE set `NEW.updated_at := now()`; return `COALESCE(NEW, OLD)`. Trigger `trg_guard_adult_no_class_day BEFORE INSERT OR UPDATE OR DELETE … FOR EACH ROW`. `REVOKE EXECUTE … FROM PUBLIC, anon`

**Checkpoint**: table, RLS, seed and lock exist in the migration file.

---

## Phase 3: User Story 1 — Members are not charged for classes the academy does not give (Priority: P1) 🎯 MVP

**Goal**: The January 2027 (and later) month charge, the Bexio invoice and the email show the discounted amount, with a separate negative line.

**Independent Test**: in `tests/sql`, a Friday Group membership in January 2027 with 01.01 closed gets `amount = price − price/5`, `missed_sessions = 1`, `sessions_in_month = 5`; a Monday Group gets the full price; the mapper test shows two lines summing to the charged amount.

### Tests for User Story 1

- [X] T006 [P] [US1] Create `tests/sql/0033_f117_membership_holiday_discount.test.sql` (header and style as `tests/sql/0028_f109p2_membership_auto_enrolment.test.sql`: every SELECT returns true; behaviour block in `BEGIN … ROLLBACK`). Static checks: RLS on `adult_no_class_days`; 4 policies all using `is_admin()`; trigger `trg_guard_adult_no_class_day` exists; 11 seed rows for 2027 and none on 27.05, 15.08, 01.11; the five new columns on `membership_charge_intents` with types of [data-model.md](./data-model.md); constraint `membership_charge_intents_discount_check` exists; `NOT has_function_privilege('authenticated', 'public.membership_month_quote(uuid, date)', 'EXECUTE')`. Behaviour (rolled back, create a test Group on weekday 5 and one on weekday 1 plus one membership each, reusing the fixture approach of the `0028` test): quote for `2027-01-01` → Friday `(100.00, 5, 1, {2027-01-01}, 20.00, 80.00)` with price 100; Monday → `missed 0`, amount 100; quote for `2026-12-01` with a December row inserted while the trigger is disabled (`ALTER TABLE … DISABLE TRIGGER` inside the rolled-back block) → no discount; all Fridays of a month closed → amount 0; rounding: price 110, 1 of 5 → discount 22.00, price 99.95, 1 of 4 → discount 25.00 (24.9875 rounded to 0.05); `create_membership_charges('2027-01-01')` inserts the Friday charge with `full_amount 100, discount_amount 20, amount 80` and the Monday charge with `discount_amount 0, full_amount 100`; whole month closed → no `month` row; inserting a row with `starts_on` in the current Zurich month raises `month_already_invoiced`
- [X] T007 [P] [US1] Extend `supabase/functions/_shared/billing/membership-mapper.test.ts`: (a) month intent without discount fields → one line, unchanged; (b) month intent with `full_amount 100, discount_amount 20, missed_sessions 1, sessions_in_month 5, missed_dates ['2027-01-01']`, `amount 80` → two lines `{text: label, amount: 1, unitPrice: 100}` and `{text: 'Holiday discount: 01.01.2027 (1 of 5 sessions)', amount: 1, unitPrice: -20}`; (c) two dates → `'Holiday discount: 06.05.2027, 27.05.2027 (2 of 4 sessions)'` with dates sorted; (d) `cancel_fee` intent with discount fields present → one line; (e) sum of line `unitPrice × amount` equals `intent.amount`
- [X] T008 [P] [US1] Extend `supabase/functions/_shared/billing/financial-service.membership.test.ts`: the repo row → `MembershipPeriodIntentRow` mapping carries `full_amount`, `discount_amount`, `sessions_in_month`, `missed_sessions`, `missed_dates` from an embedded `membership_charge_intents` object or one-element array, and leaves them undefined when the embed is null (follow how the existing tests stub `fetch`/repo)

### Implementation for User Story 1

- [X] T009 [US1] In `supabase/migrations/0033_f117_membership_holiday_discount.sql` section 4: `ALTER TABLE public.membership_charge_intents ADD COLUMN full_amount numeric(10,2), ADD COLUMN discount_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0), ADD COLUMN sessions_in_month smallint, ADD COLUMN missed_sessions smallint NOT NULL DEFAULT 0 CHECK (missed_sessions >= 0), ADD COLUMN missed_dates date[] NOT NULL DEFAULT '{}'`; then `ADD CONSTRAINT membership_charge_intents_discount_check CHECK (full_amount IS NULL OR amount = full_amount - discount_amount)`; `COMMENT ON COLUMN` for each
- [X] T010 [US1] In the same migration section 5: `CREATE OR REPLACE FUNCTION public.membership_month_quote(p_membership_id uuid, p_month date) RETURNS TABLE (full_amount numeric, sessions_in_month integer, missed_sessions integer, missed_dates date[], discount_amount numeric, amount numeric) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''` implementing [research.md R2](./research.md): month start `date_trunc('month', p_month)::date`, month end `(start + interval '1 month - 1 day')::date`; join `public.memberships` → `public.groups` for `monthly_price_amount` and `weekday`; return no row if either is missing; `sessions` = count of `generate_series` dates with `extract(dow FROM d) = weekday`; `missed_dates` = `array_agg(d ORDER BY d)` of those dates `EXISTS` in `public.adult_no_class_days` with `d BETWEEN starts_on AND ends_on`, forced to `'{}'` when start `< date '2027-01-01'`; discount = price if `missed = sessions`, else `round(price * missed / sessions * 20) / 20`; amount = price − discount. `REVOKE EXECUTE … FROM PUBLIC, anon, authenticated; GRANT EXECUTE … TO service_role`
- [X] T011 [US1] In the same migration section 6: `CREATE OR REPLACE FUNCTION public.create_membership_charges(p_on date)` copied verbatim from `supabase/migrations/0028_f109p2_membership_auto_enrolment.sql` (lines 236–329), changing only the `month` branch: declare `q record`; `SELECT * INTO q FROM public.membership_month_quote(membership_row.id, p_on)`; if `q IS NULL` (no row) fall back to the old insert with `full_amount = monthly_price_amount`; if `q.amount <= 0` skip without inserting; otherwise insert `amount = q.amount, full_amount = q.full_amount, discount_amount = q.discount_amount, sessions_in_month = q.sessions_in_month, missed_sessions = q.missed_sessions, missed_dates = q.missed_dates`, keeping `ON CONFLICT (membership_id, period_key) DO NOTHING` and the counter. Keep the `cancel_fee` branch and the `agc.membership_charge_job` set_config calls unchanged. Re-issue the same REVOKE/GRANT as `0028`
- [X] T012 [US1] In the same migration section 7: `CREATE OR REPLACE FUNCTION public.ensure_started_month_charge(p_membership_id uuid, p_on date)` copied verbatim from `0028` (lines 461–497) with the same quote logic in its single insert; return `false` when `q.amount <= 0`. Re-issue the same REVOKE/GRANT as `0028`
- [X] T013 [US1] In `supabase/functions/_shared/billing/membership-mapper.ts`: add optional fields `full_amount?: number | null; discount_amount?: number | null; sessions_in_month?: number | null; missed_sessions?: number | null; missed_dates?: string[] | null` to `MembershipPeriodIntentRow`; export `holidayDiscountText(dates: string[], missed: number, sessions: number): string` → `Holiday discount: dd.mm.yyyy[, …] (missed of sessions sessions)` (dates sorted ascending, formatted without `Date` timezone conversion, by splitting `YYYY-MM-DD`); in `membershipPeriodToInvoiceInput`, when `claim_kind === 'month'` and `Number(discount_amount) > 0` and `full_amount != null`, emit the two lines of [contracts/backend.md §4](./contracts/backend.md); otherwise the current single line
- [X] T014 [US1] In `supabase/functions/_shared/billing/financial-service.ts` `createMembershipInvoiceRepo().getIntent`: extend the select to `…,collection_subjects(client_id,membership_ref,display_label),membership_charge_intents(full_amount,discount_amount,sessions_in_month,missed_sessions,missed_dates)`, extend the row type, normalise the embed (object or array), and copy the five fields (as numbers / string array) into the returned row
- [X] T015 [US1] Run `deno test --allow-env --allow-net=none` in `supabase/functions/` and `deno check supabase/functions/membership-collection-run/index.ts` (or the entry the function uses); fix until green
- [X] T016 [US1] Commit Phase 2 + US1 (migration, SQL test, mapper, repo, Deno tests) as "015 US1: descuento por festivos en el cobro mensual y la factura"

**Checkpoint**: US1 is testable from SQL and Deno alone.

---

## Phase 4: User Story 2 — The Admin records the no-class days (Priority: P1)

**Goal**: An "No-class days" tab in both Admin pages to list, add, edit and delete days; locked months are read-only.

**Independent Test**: Vitest for the lib; in the preview, the scenarios 1–4 of [quickstart.md](./quickstart.md).

### Tests for User Story 2

- [X] T017 [P] [US2] Create `src/lib/adultNoClassDays.test.js` (style of `src/lib/groups.test.js`, mocked `@/lib/customSupabaseClient`): `listNoClassDays` selects `id,starts_on,ends_on,reason,note` ordered by `starts_on`; `saveNoClassDay` inserts without id and updates by id, defaulting `ends_on` to `starts_on` and trimming `note` (empty → null); `deleteNoClassDay` deletes by id; `isMonthLocked('2026-12-15', new Date('2026-12-08T12:00:00Z'))` → true, `isMonthLocked('2027-01-01', same)` → false, `isMonthLocked('2027-01-01', new Date('2026-12-31T23:30:00Z'))` → true (00:30 Zurich on 1 Jan); `validateNoClassDay` rejects missing start, end < start, range > 92 days, note > 200; `friendlyError` maps `month_already_invoiced` to the copy of [contracts/admin-ui.md](./contracts/admin-ui.md)

### Implementation for User Story 2

- [X] T018 [US2] Create `src/lib/adultNoClassDays.js` with `NO_CLASS_REASONS = ['public_holiday','academy_holiday','other']`, `NO_CLASS_REASON_LABELS`, `listNoClassDays`, `saveNoClassDay`, `deleteNoClassDay`, `isMonthLocked(dateIso, now = new Date())` (compare the date's month with the current month in `Europe/Zurich` using `Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Zurich'})`), `validateNoClassDay`, `friendlyError`, `formatSwissDate` (`dd.mm.yyyy` + short English weekday)
- [X] T019 [US2] Create `src/components/admin/AdultNoClassDaysPanel.jsx` following [contracts/admin-ui.md](./contracts/admin-ui.md) and the look of `src/components/admin/GroupManagementPanel.jsx` / `kids/KidsSemestersTab.jsx` (Card, Input, Label, Button, `useToast`, dark theme classes): list, form (add/edit), delete with `window.confirm`, "Locked (invoiced)" badge instead of buttons when `isMonthLocked(row.starts_on)`, loading and empty states, inline validation from `validateNoClassDay`
- [X] T020 [P] [US2] Add tab `value="no-class-days"` label "No-class days" with `<AdultNoClassDaysPanel />` to `src/pages/AdminDashboardPage.jsx`, next to the "groups" tab
- [X] T021 [P] [US2] Add the same tab to `src/pages/new-frontend/NewAdminPage.jsx`, matching how that page declares its tabs
- [X] T022 [US2] Run `npm run lint -- --ignore-pattern ".claude/**"` and `npm test`; fix until green
- [X] T023 [US2] Commit as "015 US2: pantalla de días sin clase de adultos en las dos webs"

**Checkpoint**: the Admin can manage the list in both websites (once the migration is applied).

---

## Phase 5: User Story 3 — The Admin can check what was discounted (Priority: P2)

**Goal**: The breakdown is visible to the Admin (Collections) and to the member (payments), current and new website.

**Independent Test**: Vitest for `formatDiscountLine` and the extended selects.

### Tests for User Story 3

- [X] T024 [P] [US3] Extend `src/lib/membershipCollection.test.js`: `listCollectionSubjects` select string contains `membership_charge_intents(full_amount,discount_amount,missed_sessions,sessions_in_month,missed_dates)` inside `membership_period_intents(...)`; `formatDiscountLine` returns `'CHF 100.00 − CHF 20.00 holiday discount (01.01.2027, 1 of 5 sessions)'` for the January example, `''` for no discount, null embed or array embed with no discount

### Implementation for User Story 3

- [X] T025 [US3] In `src/lib/membershipCollection.js`: add the charge-intent embed to the `listCollectionSubjects` select and export `formatDiscountLine(intent)` (accepts the period intent, reads `membership_charge_intents` as object or array, amounts with two decimals)
- [X] T026 [US3] Find the member-side select that feeds `src/components/payments/MembershipCollectionSection.jsx` and the inline list in `src/pages/PaymentsPage.jsx` (and `src/pages/new-frontend/NewPaymentsPage.jsx` if it has its own query); add the same embed there
- [X] T027 [P] [US3] Show `formatDiscountLine(intent)` as a second small line (when not empty) in `src/components/admin/MembershipCollectionsPanel.jsx`
- [X] T028 [P] [US3] Same in `src/components/payments/MembershipCollectionSection.jsx`
- [X] T029 [P] [US3] Same in the inline membership list of `src/pages/PaymentsPage.jsx` (around the `{intent.period_key} · CHF {intent.amount}` line)
- [X] T030 [US3] Run `npm run lint -- --ignore-pattern ".claude/**"` and `npm test`; fix until green
- [X] T031 [US3] Commit as "015 US3: desglose del descuento para el Admin y el socio"

---

## Phase 6: Polish, PR and production

- [X] T032 Update `docs/sdd-brownfield/project-context.md` with one line for migration `0033_f117_membership_holiday_discount` (what it adds, depends on `0028`/`0029`) and add the feature to `specs/features/README.md` if that file lists features; commit "015: documentación"
- [X] T033 Final gate: `npm run lint -- --ignore-pattern ".claude/**"`, `npm test`, Deno tests; report results to the person and **ask** before opening the PR
- [ ] T034 With the person's yes: `git push -u origin sdd/015-membership-holiday-discount` and `gh pr create --repo albertgarcia99/web_application --base main` (body: summary, migration + deploy order, quickstart scenarios, attribution line). Give the person the Vercel preview link and the scenarios of [quickstart.md](./quickstart.md)
- [X] T035 (applied 2026-12-08 as version 20261208160000; 9 static checks true in production) Production migration, only with an explicit yes for it after explaining what changes, that it is not undone by rollback (compensation = a later migration restoring the `0028` functions) and that a failure rolls back the whole file: install the Supabase CLI if missing; `supabase migration list`; renumber the file in the PR if `0033` is taken; copy to a temp workdir as `YYYYMMDDHHMMSS_0033_f117_membership_holiday_discount.sql`; `db push --dry-run`, then `--yes`; run `tests/sql/0033_f117_membership_holiday_discount.test.sql` and report every result; read-only query of active adult Groups' weekdays with members to tell the person who gets a January discount
- [X] T036 (deployed 2026-12-08 from sdd/015-membership-holiday-discount, version 8, verify_jwt false) Edge Function deploy, only after T035 and with an explicit yes: explain that from now on January invoices for affected members carry two lines; deploy `membership-collection-run` with `--no-verify-jwt` from the branch the person names (Deno tests green first)
- [ ] T037 Remind the person to merge the PR before 31 December 23:05 UTC so the Admin screen is live; never merge to `main` yourself

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → US1 → US2 → US3 → Phase 6.
- US2 needs Phase 2 only (the table); it can be built before US1 if needed, but US1 is committed first because it carries Phase 2.
- US3 needs US1's columns (T009).
- T035 (migration) before T036 (deploy): the new `getIntent` embed needs the columns.
- Within US1: T009 → T010 → T011/T012 (same file, sequential); T013 and T014 are independent of the SQL.

## Parallel Opportunities

- US1: T006, T007, T008 in parallel; then T013 ∥ T014 while the SQL tasks proceed.
- US2: T020 ∥ T021 after T019.
- US3: T027 ∥ T028 ∥ T029 after T025/T026.

## Implementation Strategy

1. **MVP = Phase 2 + US1**: with only these and the migration applied, January invoices already come out discounted (the seed covers 1 January). The Edge Function deploy adds the explanatory line.
2. **US2**: lets the Admin correct or add days before 1 January and for the rest of 2027.
3. **US3**: transparency on screens.
4. Target: PR, migration and deploy before 19 December 2026.

## Notes

- One commit per user story; push only to `sdd/015-membership-holiday-discount`.
- Do not touch `.cursor/` beyond the hook-managed block, the CI workflows, the constitution or Kids tables.
- Money is `numeric(10,2)` everywhere; never compute money with JS floats in SQL paths.
