# Research: Automatic Membership enrolment from a purchase

Feature 012. Spec: [spec.md](spec.md). Decisions taken on 2026-12-06 from the code on `main` (`5329875`).

## R-01 Where the Membership is created

- **Decision**: The Membership is created by an `AFTER INSERT` trigger on `public.bookings`. The trigger is `SECURITY DEFINER` and fires only when the booked product (`public.lessons` row matched by `lesson_code`) has `is_subscription = true`. The insert sits inside its own `BEGIN … EXCEPTION` block: a failure is recorded as a needs-attention item and never rolls back the booking (FR-005).
- **Rationale**:
  - The booking is inserted from the browser with the client's JWT (`createBooking` in `src/lib/bookings.js`), and `guard_membership_create` refuses non-Admin inserts.
  - A database trigger runs on the server, in the same transaction, for both the current `/lessons` page and the new frontend (`/new`). No client code can skip it, and it needs no new Edge Function.
- **Alternatives considered**:
  - Calling an Edge Function from `LessonsPage.jsx` after the booking. Rejected: the browser can skip the call, it adds a deploy, and it has to be duplicated in `/new`.
  - Doing it in `billing-issue-invoice`. Rejected: invoicing can fail or be retried, while the purchase still happened.

## R-02 How the system is allowed past the F1.09 guards

- **Decision**: Use two transaction-local settings, following the existing `agc.membership_charge_job` pattern:
  - `agc.membership_auto_enrol` = `on`, only inside the enrol function. It lets `guard_membership_create` accept the insert for the booking's own `user_id`, with status `pending_payment`, `group_id` NULL and `origin = 'purchase'`.
  - `agc.membership_auto_activate` = `on`, only inside the activate function. It lets `guard_membership_status_transition` accept `pending_payment → active`.

  Both functions are `SECURITY DEFINER` with `search_path = ''`. EXECUTE is revoked from `PUBLIC`, `anon` and `authenticated`, except the trigger path.
- **Rationale**: This is the same proven mechanism the 1st-of-month job uses. No client can set the flag through PostgREST, because the setting is only set inside definer functions.
- **Alternatives considered**: A service-role bypass based on `auth.role()`. Rejected: it widens the bypass to every service-role write.

## R-03 Group not chosen at purchase (answer 1B)

- **Decision**: `memberships.group_id` becomes nullable, only for `origin = 'purchase'` (CHECK: `group_id IS NOT NULL OR origin = 'purchase'`). Manual creation still requires a Group (F1.09 behaviour unchanged). Other rules:
  - `create_membership_charges` skips Memberships with `group_id IS NULL` (FR-003).
  - `membership_fixed_places` already filters by status. It also requires `group_id IS NOT NULL`.
  - Duplicate protection while there is no Group: a partial unique index on `(user_id, source_lesson_code)` where `group_id IS NULL AND status IN ('pending_payment','active','paused')`. With a Group, the existing `(user_id, group_id)` index applies.
- **Rationale**: Answer 1B. The academy assigns the class.
- **Alternatives considered**: A placeholder "unassigned" Group. Rejected: it would collide with the one-live-per-Group rule and leak into rosters.

## R-04 Activation on payment

- **Decision**: In `reconciliation-service.ts`, the existing `invoice.status === 'paid'` branch for non-membership documents gets a new optional dependency, `onBookingPaid(bookingId, now)`, next to `onCampConfirmed`. `bexio-reconcile` wires it to the RPC `activate_membership_from_booking(p_booking_id uuid, p_now timestamptz)`. The RPC:
  - activates only when the Membership is `pending_payment`, `origin = 'purchase'`, linked to that booking, and the client `profiles.is_active` is true (FR-007);
  - is idempotent: a second call is a no-op;
  - records `reason = 'first_invoice_paid'` in `membership_state_events`.
- **Rationale**: Camps already confirm the same way (`confirmCampRegistrationIfPending`). Bexio reports `paid` only when `remaining = 0`, so partial payments never activate (FR-006).
- **Alternatives considered**: A trigger on `billing_documents.status`. Rejected: the reconcile code already owns "paid" side effects, and keeping them in one place is easier to test.

## R-05 First month and late payment (answer 2A)

- **Decision**: The first invoice pays the month of purchase (Zurich `booking.created_at`). The function `ensure_started_month_charge(p_membership_id, p_on date)` runs on activation and on Group assignment. When:
  - the Membership is `active` and has a Group,
  - `p_on` is in a later month than the purchase month,
  - and no `month` charge intent exists yet for `p_on`'s month,

  it inserts the `membership_charge_intents` row (`kind = 'month'`, period of `p_on`) with `ON CONFLICT DO NOTHING`. F1.26 then invoices it on the next hourly run. The next 1st works as today.
- **Rationale**: No double charge, and no free month (FR-008, SC-003), without changing F1.09's 1st-of-month job.
- **Alternatives considered**: Charging the started month on the next 1st together with the new month. Rejected: two invoices on one day, and the job only looks at the current month.

## R-06 Past purchases (answer 3A)

- **Decision**: An Admin-only view, `membership_purchase_backlog`, lists bookings of subscription products with no linked Membership. The Admin RPC `admin_create_membership_from_booking(p_booking_id)` (checks `is_admin()`) runs the same enrol function. Nothing is created without the Admin.
- **Rationale**: Answer 3A. One code path for new and past purchases.

## R-07 Needs-attention list

- **Decision**: An Admin-only view, `membership_needs_attention`, that unions:
  - past or new subscription bookings without a Membership;
  - purchase Memberships without a Group;
  - repeat purchases (a second booking of the same product while a live Membership exists);
  - first invoices that are cancelled or credited;
  - paid first invoices of inactive clients (no activation).

  Repeat purchases and enrol failures are recorded in a small table, `membership_enrolment_issues`, with one row per booking and kind.
- **Rationale**: FR-011 and SC-001 need a visible item whenever automation could not finish.

## R-08 Price

- **Decision**: `monthly_price_amount = lessons.price_amount` (numeric) at purchase time. `bookings.price` (text) is not read, and its known debt is not touched (constitution V).

## R-09 Deploy

- **Decision**:
  - Migration `0028_f109p2_membership_auto_enrolment.sql`, applied to production from a scratch workdir as a single timestamped migration, after a dry run. Production history uses timestamped names; never run a plain `db push`.
  - Redeploy `bexio-reconcile` after its tests pass.
  - Each step needs the product owner's explicit yes (CLAUDE.md).

## Note found while applying 0028 (2026-12-06)

`public.memberships` has no `created_at` column. Its creation moment is `start_date` (default `now()` since `0024`). `0028` uses `start_date` for the enrolment date and the booking `created_at` for the needs-attention date. The first attempt to apply `0028` failed on this and was rolled back with no change to production.
