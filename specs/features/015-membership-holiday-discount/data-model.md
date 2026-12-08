# Data Model: Holiday discount on the monthly adult membership invoice

**Feature**: [spec.md](./spec.md) · **Migration**: `supabase/migrations/0033_f117_membership_holiday_discount.sql` (number provisional, see [research.md R8](./research.md))

## New table `public.adult_no_class_days`

| Column | Type | Rules |
|---|---|---|
| `id` | uuid PK | `gen_random_uuid()` |
| `starts_on` | date NOT NULL | |
| `ends_on` | date NOT NULL | `ends_on >= starts_on`; range ≤ 92 days |
| `reason` | text NOT NULL | CHECK in (`public_holiday`, `academy_holiday`, `other`) |
| `note` | text NULL | ≤ 200 characters |
| `created_by` | uuid NULL → `profiles(id)` | default `auth.uid()` |
| `created_at` / `updated_at` | timestamptz | `now()` |

- Index on `(starts_on, ends_on)`.
- RLS on. Policies `*_admin_select|insert|update|delete` `TO authenticated USING/WITH CHECK (public.is_admin())`. No anon access. `service_role` ALL.
- Trigger `trg_guard_adult_no_class_day` BEFORE INSERT/UPDATE/DELETE → `guard_adult_no_class_day()`: raises `month_already_invoiced` when the relevant `starts_on` is before `date_trunc('month', timezone('Europe/Zurich', now()))::date + interval '1 month'`. Also sets `updated_at` on update.
- Seed (inserted before the trigger, idempotent `WHERE NOT EXISTS` on `starts_on`): 2027 dates of [research.md R5](./research.md), reason `public_holiday` (days not official in Bezirk Bremgarten → `academy_holiday`), note = holiday name.

## Changed table `public.membership_charge_intents`

| New column | Type | Rules |
|---|---|---|
| `full_amount` | numeric(10,2) NULL | monthly price at charge time; NULL on rows created before this feature and on `cancel_fee` |
| `discount_amount` | numeric(10,2) NOT NULL DEFAULT 0 | `>= 0` |
| `sessions_in_month` | smallint NULL | 4 or 5 for a weekly Group |
| `missed_sessions` | smallint NOT NULL DEFAULT 0 | `0 <= missed_sessions` |
| `missed_dates` | date[] NOT NULL DEFAULT `'{}'` | the no-class dates counted |

- New CHECK `membership_charge_intents_discount_check`: `full_amount IS NULL OR amount = full_amount - discount_amount`.
- Existing `amount > 0`, `UNIQUE (membership_id, period_key)` and RLS (Admin read, owner read) unchanged. Existing rows get the defaults; nothing is recalculated.

## New function `public.membership_month_quote(p_membership_id uuid, p_month date)`

Returns one row: `full_amount numeric, sessions_in_month int, missed_sessions int, missed_dates date[], discount_amount numeric, amount numeric`.

- `p_month` is any date in month M; the function uses `date_trunc('month', p_month)`.
- Reads `memberships.monthly_price_amount` and `groups.weekday` through `memberships.group_id`. Returns no row if the Membership or Group is missing.
- Months before `2027-01-01`: `missed_sessions = 0`, `discount_amount = 0`.
- Formula and rounding: [research.md R2](./research.md).
- `SECURITY DEFINER`, `search_path = ''`, `STABLE`. EXECUTE for `service_role` only (the charge functions run as definer).

## Replaced functions (same signatures, `CREATE OR REPLACE`)

- `create_membership_charges(date)`: body of `0028` kept verbatim except the `month` insert: it calls `membership_month_quote(id, p_on)`; if `amount <= 0` it inserts nothing; otherwise it inserts `amount`, `full_amount`, `discount_amount`, `sessions_in_month`, `missed_sessions`, `missed_dates`. The `cancel_fee` branch is unchanged (10 % of the previous month's charged `amount`).
- `ensure_started_month_charge(uuid, date)`: same change in its single insert. Grants unchanged.

## States

No new statuses. A month fully closed simply has no `month` charge; the next 1st finds `prev_amount IS NULL` and does not add a fee or cancel (existing behaviour).

## Edge Function types

`MembershipPeriodIntentRow` (`_shared/billing/membership-mapper.ts`) gains optional `full_amount`, `discount_amount`, `sessions_in_month`, `missed_sessions`, `missed_dates` (from the embedded charge intent).
