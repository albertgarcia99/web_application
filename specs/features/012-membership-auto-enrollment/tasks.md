# Tasks: Automatic Membership enrolment from a purchase

**Input**: Design documents from `specs/features/012-membership-auto-enrollment/`: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts](contracts/membership-auto-enrolment.md), [quickstart.md](quickstart.md).

**Tests**: These are included because the constitution's testing gate and CLAUDE.md require lint, Vitest, Deno and the SQL assertions for every migration.

**Format**: `- [ ] [ID] [P?] [Story] Description with file path`

---

## Phase 1: Setup

- [X] T001 Confirm `0028` is the next free migration number in `supabase/migrations/` (`0006`, `0007` and `0025` stay as they are) and that production history ends at `0027` (`npx supabase@latest migration list --remote`, read only)
- [X] T002 [P] Confirm in production, read only, that `public.lessons` has `is_subscription` and `price_amount` (numeric) and that `public.bookings` has `lesson_code`, `user_id` and `created_at`, using `npx supabase@latest migration fetch` output or the existing migrations; record any mismatch in `specs/features/012-membership-auto-enrollment/research.md`

---

## Phase 2: Foundational (blocks every story)

- [X] T003 Create `supabase/migrations/0028_f109p2_membership_auto_enrolment.sql`, section 1, with these columns, constraints and indexes (data-model.md "Changed: memberships"):
  - `memberships.origin`, `source_booking_id` (UNIQUE, FK `bookings` ON DELETE RESTRICT) and `source_lesson_code`;
  - drop NOT NULL on `group_id`, with CHECK `group_id IS NOT NULL OR origin = 'purchase'`;
  - the partial unique index on `(user_id, source_lesson_code)` where `group_id IS NULL` and the status is live;
  - `membership_state_events.reason` with its CHECK.
- [X] T004 In `0028`, section 2, create `public.membership_enrolment_issues` with UNIQUE `(booking_id, kind)`, RLS enabled, an Admin-only SELECT policy using `public.is_admin()`, REVOKE ALL from `anon` and `authenticated`, GRANT SELECT to `authenticated`, and GRANT ALL to `service_role`
- [X] T005 In `0028`, section 3, replace `guard_membership_create`, `guard_membership_status_transition` and `record_membership_state_event` (research R-02, data-model "Changed functions"):
  - accept `agc.membership_auto_enrol` for a purchase insert into `pending_payment` without a Group, for an active client;
  - accept `agc.membership_auto_activate` for `pending_payment → active`;
  - copy `agc.membership_event_reason` into `reason`;
  - keep every existing F1.09 branch byte-for-byte equivalent.
- [X] T006 In `0028`, section 4, replace `create_membership_charges(date)` so it skips rows with `group_id IS NULL`, and recreate the view `membership_fixed_places` with `AND group_id IS NOT NULL`, keeping `security_invoker` and the grants
- [X] T007 [P] Create `tests/sql/0028_f109p2_membership_auto_enrolment.test.sql` with these static assertions:
  - RLS is on for `membership_enrolment_issues`, which has no authenticated write policy;
  - the `group_id` CHECK exists, and so do the partial unique index and the `reason` CHECK;
  - `create_membership_charges` skips a membership without a Group (inside a rolled-back transaction);
  - the manual Admin create still requires a Group.

**Checkpoint**: The schema allows purchase Memberships. F1.09 manual behaviour is unchanged.

---

## Phase 3: User Story 1 - A purchase creates the Membership (P1) 🎯 MVP

**Goal**: Every Adult Membership purchase yields a Pending Payment Membership without a Group, or a visible issue.

**Independent Test**: Insert a booking for a subscription product. One purchase Membership exists. A non-subscription booking creates none. A repeat booking creates a `duplicate_purchase` issue, and the booking still succeeds.

- [X] T008 [US1] In `0028`, section 5, create `public.enrol_membership_from_booking(p_booking_id uuid, p_reason text)` (`SECURITY DEFINER`, `search_path = ''`). It:
  - looks up the booking and `lessons` by `lesson_code`;
  - returns `not_subscription` when `is_subscription` is not true, and `inactive_client` when the client is inactive;
  - returns `already_enrolled` when a Membership already has this `source_booking_id`;
  - when a live Membership exists for the same client and product, inserts a `duplicate_purchase` issue and returns `already_enrolled`;
  - otherwise sets `agc.membership_auto_enrol` and `agc.membership_event_reason` locally and inserts a Membership with `origin = 'purchase'`, `status = 'pending_payment'`, `group_id` NULL, `monthly_price_amount = lessons.price_amount`, `source_booking_id` and `source_lesson_code`, then returns the JSON from contracts.

  REVOKE EXECUTE from `PUBLIC`, `anon` and `authenticated`.
- [X] T009 [US1] In `0028`, section 5, create the trigger function and trigger `trg_bookings_enrol_membership` (AFTER INSERT ON `public.bookings`, `SECURITY DEFINER`). It calls `enrol_membership_from_booking(NEW.id, 'purchase')` inside `BEGIN … EXCEPTION WHEN OTHERS`; on error it inserts an `enrol_failed` issue (no personal data in `detail`) and always returns NEW, so the booking never fails (FR-005)
- [X] T010 [P] [US1] Add assertions to `tests/sql/0028_f109p2_membership_auto_enrolment.test.sql`, in rolled-back transactions:
  - a subscription booking creates exactly one purchase Membership with the lesson price;
  - a non-subscription booking creates none;
  - a second booking of the same product creates a `duplicate_purchase` issue and no second Membership;
  - a forced enrol error still keeps the booking and writes an `enrol_failed` issue.
- [X] T011 [P] [US1] In `src/pages/ProfileManagementPage.jsx` (`MyMembershipSection`), show "Group to be assigned by the academy" when `membership.groups` is null, and add a Vitest case for the label helper in `src/lib/memberships.test.js` (export a pure `membershipGroupLabel(membership)` from `src/lib/memberships.js`)

**Checkpoint**: Purchases create Memberships. The client sees them.

---

## Phase 4: User Story 2 - Paying the first invoice activates it (P1)

**Goal**: A fully paid first invoice moves the purchase Membership to Active at the next reconcile, at most once.

**Independent Test**: In Deno, a fake provider returns `paid` for a booking document, and `onBookingPaid` is called once. It is not called for `partially_paid` or for an already `paid` document. In SQL, the activate RPC turns pending into active once and refuses an inactive client.

- [X] T012 [US2] In `0028`, section 6, create `public.activate_membership_from_booking(p_booking_id uuid, p_now timestamptz)` (`SECURITY DEFINER`; EXECUTE for `service_role` only). It:
  - finds the Membership by `source_booking_id`;
  - returns `{activated:false, reason}` for `no_membership`, `not_purchase` or `not_pending`;
  - when the client is inactive, inserts an `inactive_client_paid` issue and returns `inactive_client`;
  - otherwise sets `agc.membership_auto_activate` and `agc.membership_event_reason = 'first_invoice_paid'` locally, updates the status to `active`, calls `ensure_started_month_charge(id, Zurich date of p_now)` (T016), and returns `{activated:true}`.
- [X] T013 [P] [US2] Write failing Deno tests in `supabase/functions/_shared/billing/reconciliation-service.booking.test.ts`: `onBookingPaid` is called once with `booking_id` when a non-camp, non-membership document first becomes `paid`; it is not called on `partially_paid`, nor when `previousStatus` was already `paid`; a throwing `onBookingPaid` is logged and does not fail the run
- [X] T014 [US2] In `supabase/functions/_shared/billing/reconciliation-service.ts`, add `onBookingPaid?: (bookingId: string, now: Date) => Promise<void>` to `ReconcileDeps`, and call it in the `invoice.status === 'paid'` branch when `doc.booking_id` is set, `doc.camp_registration_id` is not set and `previousStatus !== 'paid'`, wrapped in try/catch with `log({event:'booking_paid_hook_failed'})`, so that T013 passes
- [X] T015 [US2] In `supabase/functions/bexio-reconcile/index.ts`, wire `onBookingPaid` to a service-role POST to `/rest/v1/rpc/activate_membership_from_booking` with `{p_booking_id, p_now}`, and log the JSON result without personal data
- [X] T016 [P] [US2] Add SQL assertions to `tests/sql/0028_…test.sql`:
  - the RPC activates once and writes one state event with `reason = 'first_invoice_paid'` and NULL `actor_id`;
  - a second call returns `not_pending`;
  - a Membership activated by an Admin is left unchanged;
  - an inactive client gets an issue and no activation.

**Checkpoint**: Paid first invoices activate purchase Memberships.

---

## Phase 5: User Story 3 - The first month and the monthly invoices fit together (P1)

**Goal**: Each month is charged exactly once (answer 2A).

**Independent Test**: Purchase month M with activation in month M: no extra intent, and M+1 comes from the 1st job. Purchase in M with activation (and a Group) in M+1 after the 1st: exactly one `month` intent for M+1. Repeat calls add nothing.

- [X] T017 [US3] In `0028`, section 7, create `public.ensure_started_month_charge(p_membership_id uuid, p_on date)` (`SECURITY DEFINER`, internal: EXECUTE revoked from everyone except the definer functions' owner). It does nothing unless the Membership is `active`, has a Group, has `origin = 'purchase'`, and `to_char(p_on,'YYYY-MM')` is later than the Zurich month of the source booking's `created_at`. Otherwise it inserts a `membership_charge_intents` row (`kind 'month'`, period `p_on`'s month, amount `monthly_price_amount`, `'CHF'`) with `ON CONFLICT (membership_id, period_key) DO NOTHING`, setting `agc.membership_charge_job` locally only if the intents table's guards require it (check `0024`)
- [X] T018 [US3] In `0028`, section 7, create the trigger `trg_memberships_group_assigned` (AFTER UPDATE OF `group_id` ON `memberships`, when OLD.group_id IS NULL and NEW.group_id IS NOT NULL) that calls `ensure_started_month_charge(NEW.id, Zurich today)`
- [X] T019 [P] [US3] Add SQL assertions to `tests/sql/0028_…test.sql` for the four timing cases in research R-05:
  - same-month activation: no intent;
  - activation after the 1st with a Group: one intent;
  - Group assigned after the 1st: one intent;
  - repeated call: still one.

**Checkpoint**: No double charge and no free month.

---

## Phase 6: User Story 4 - The Admin keeps control (P2)

**Goal**: The Admin sees the origin, assigns Groups and sees needs-attention items.

**Independent Test**: In the Admin panel, a purchase row shows the "From purchase" badge and a Group select. Saving a Group removes it from "Needs attention". Manual activate and cancel still work.

- [X] T020 [US4] In `0028`, section 8, create the view `public.membership_needs_attention` (`security_invoker`, rows filtered by `public.is_admin()`) that unions:
  - purchase Memberships with no Group;
  - open `membership_enrolment_issues`;
  - backlog rows from T024.

  The columns are `kind`, `booking_id`, `membership_id`, `client_name`, `lesson_code`, `created_at` and `invoice_status`. GRANT SELECT to `authenticated`.
- [X] T021 [P] [US4] In `src/lib/memberships.js`, add `listNeedsAttention()`, `assignMembershipGroup(membershipId, groupId)` (an update of `group_id` only) and `createMembershipFromBooking(bookingId)` (RPC), and include `origin`, `source_booking_id` and `source_lesson_code` in the `listMemberships` select. Add Vitest cases with the existing Supabase mock pattern in `src/lib/memberships.test.js`
- [X] T022 [US4] In `src/components/admin/MembershipManagementPanel.jsx`:
  - add a "From purchase" badge for `origin === 'purchase'`;
  - add a Group select with a Save button on rows with no Group;
  - add a "Needs attention" card listing `listNeedsAttention()` rows by kind (no group, enrol failed, duplicate purchase, cancelled first invoice, inactive client paid, past purchase), with a "Create membership" button on past-purchase rows;
  - reload after each action;
  - keep the existing create and lifecycle actions unchanged.
- [X] T023 [P] [US4] Add an SQL assertion that an authenticated non-Admin selecting `membership_needs_attention` gets no rows, and that the Admin can update `group_id` on a purchase Membership

**Checkpoint**: The Admin can finish what automation leaves open.

---

## Phase 7: User Story 5 - Clients who bought before this feature (P2)

**Goal**: A list of past membership purchases with one-click enrolment (answer 3A).

**Independent Test**: The backlog lists old subscription bookings without a Membership. The RPC creates one Pending Payment Membership without a Group, the row leaves the list, and a second click returns `already_enrolled`. A non-Admin is refused.

- [X] T024 [US5] In `0028`, section 8 (before T020's view), create the view `public.membership_purchase_backlog` (`security_invoker`, filtered by `is_admin()`): subscription bookings with no Membership whose `source_booking_id` is that booking, excluding bookings that already have a `duplicate_purchase` issue, with client name, lesson, date and first invoice status from `billing_documents`
- [X] T025 [US5] In `0028`, section 8, create `public.admin_create_membership_from_booking(p_booking_id uuid)` (`SECURITY DEFINER`, `search_path = ''`). It raises `42501` unless `public.is_admin()`, then returns `enrol_membership_from_booking(p_booking_id, 'admin_backlog')`. GRANT EXECUTE to `authenticated`
- [X] T026 [P] [US5] Add SQL assertions: the backlog shows a pre-existing subscription booking; the Admin RPC enrols it once; a non-Admin call raises `42501`

**Checkpoint**: Past purchases can be enrolled in one click each.

---

## Phase 8: Polish and delivery

- [X] T027 [P] Add a pointer note at the top of `specs/features/011-adult-memberships/spec.md`: Phase 2 auto-enrolment lives in `012-membership-auto-enrollment`, and Q1 Option A is reversed for Adult Membership products (2026-12-06)
- [X] T028 Run `npm run lint`, `npm test`, and `deno test --allow-env --allow-net=none` in `supabase/functions/`, and fix any failures
- [ ] T029 Commit one commit per finished user story on `sdd/012-membership-auto-enrollment`, then ask the product owner before pushing and opening the PR (`gh pr create --repo albertgarcia99/web_application`)
- [ ] T030 With the product owner's explicit yes for each step:
  - dry-run, then apply `0028` as one timestamped migration from a scratch workdir (never a plain `db push`);
  - deploy `bexio-reconcile` with `--no-verify-jwt`;
  - confirm `migration list` shows the new version.

  The SQL assertions in `tests/sql/0028_…` need a SQL client. If none is available, say so.
- [ ] T031 After the merge, give the product owner quickstart scenarios 1–7 to check in the live Admin panel

---

## Dependencies and order

- Setup (T001–T002) → Foundational (T003–T007) → US1 (T008–T011) → US2 (T012–T016) → US3 (T017–T019).
- US2 calls `ensure_started_month_charge`, so write T017 before applying `0028`.
- US4 and US5 depend on Foundational and US1. T024 must come before T020 in the file.
- All SQL lives in one migration file, `0028`, so its sections are written in order and are not parallel. Tasks marked [P] touch other files.

## Parallel examples

- After T003–T006: T007, T010, T016, T019, T023 and T026 (SQL test file sections, written one after another in one file but independent of the frontend), alongside T011 and T021 (frontend lib) and T013 (Deno test).
- T014 and T015 (Edge Function code) in parallel with T021 and T022 (Admin panel).

## Implementation strategy

- **MVP**: Phases 1–5 (US1, US2, US3). Purchases create Memberships, payment activates them, and months are charged once.
- **Then**: US4 (Admin control) and US5 (past purchases). Both are needed before the product owner relies on it day to day.
- **Production**: nothing reaches production without the separate yes in T030. Merging is the product owner's.
