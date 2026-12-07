# Data model: Automatic Membership enrolment

Migration `0028_f109p2_membership_auto_enrolment.sql`. It runs forward only and comes after `0024` to `0027`.

## Changed: `public.memberships`

| Column | Change | Rule |
|---|---|---|
| `group_id` | NOT NULL is dropped | CHECK `group_id IS NOT NULL OR origin = 'purchase'` |
| `origin` | new, `text NOT NULL DEFAULT 'manual'` | CHECK `origin IN ('manual', 'purchase')` |
| `source_booking_id` | new, `uuid NULL REFERENCES bookings(id) ON DELETE RESTRICT` | UNIQUE. Set only when `origin = 'purchase'` |
| `source_lesson_code` | new, `text NULL` | The product bought. Used for duplicate protection while there is no Group |

New index: a unique index on `(user_id, source_lesson_code)` where `group_id IS NULL AND status IN ('pending_payment','active','paused')`. The F1.09 index on `(user_id, group_id)` for live rows stays.

## Changed: `public.membership_state_events`

| Column | Change |
|---|---|
| `reason` | new, `text NULL`. CHECK `reason IN ('purchase', 'first_invoice_paid', 'admin_backlog')` or NULL |

`actor_id` is NULL when the system acts. `reason` says why.

## New: `public.membership_enrolment_issues`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid PK | |
| `booking_id` | uuid NOT NULL, FK to `bookings` | |
| `kind` | text | `enrol_failed`, `duplicate_purchase`, `inactive_client_paid` or `first_invoice_cancelled` |
| `detail` | text NULL | Short, with no personal data |
| `resolved_at` | timestamptz NULL | |
| `created_at` | timestamptz | |

- UNIQUE on `(booking_id, kind)`.
- RLS: Admin read only. Writes go only through the definer functions.

## Changed functions

- `guard_membership_create()`: also accepts the insert when `agc.membership_auto_enrol = 'on'` and the row is `origin = 'purchase'`, `status = 'pending_payment'` and `group_id IS NULL`, for an active client.
- `guard_membership_status_transition()`: also accepts `pending_payment → active` when `agc.membership_auto_activate = 'on'`.
- `record_membership_state_event()`: copies `agc.membership_event_reason` into `reason`.
- `create_membership_charges(date)`: skips rows with `group_id IS NULL`.
- View `membership_fixed_places`: adds `AND group_id IS NOT NULL`.

## New functions (`SECURITY DEFINER`, `search_path = ''`)

- `enrol_membership_from_booking(p_booking_id uuid, p_reason text)`:
  - creates the purchase Membership, or records a `duplicate_purchase` issue;
  - takes the price from `lessons.price_amount`;
  - is called by the bookings trigger (`reason = 'purchase'`) and by the Admin backlog RPC (`'admin_backlog'`).
- Trigger `trg_bookings_enrol_membership`: AFTER INSERT ON `bookings`. It looks up `lessons.is_subscription` by `lesson_code` and calls the enrol function in an exception block. On failure it writes an `enrol_failed` issue.
- `activate_membership_from_booking(p_booking_id uuid, p_now timestamptz)`:
  - is service role only;
  - runs pending → active under the conditions in research R-04, records an `inactive_client_paid` issue when the client is inactive, then calls `ensure_started_month_charge`.
- `ensure_started_month_charge(p_membership_id uuid, p_on date)`: implements research R-05. It inserts into `membership_charge_intents` with `ON CONFLICT DO NOTHING`.
- Trigger on `memberships` AFTER UPDATE OF `group_id`: when a Group is first set on an active purchase Membership, it calls `ensure_started_month_charge` with today's date (Zurich).
- `admin_create_membership_from_booking(p_booking_id uuid)`: checks `is_admin()` and calls the enrol function with `'admin_backlog'`.

## New views (`security_invoker`, Admin only through RLS on the base tables and the `is_admin()` filter)

- `membership_purchase_backlog`: bookings whose product is a subscription and that have no Membership with that `source_booking_id`. Shows client, product, date and first invoice status.
- `membership_needs_attention`: backlog rows, purchase Memberships without a Group, and open `membership_enrolment_issues`.

## States

```mermaid
stateDiagram-v2
  [*] --> pending_payment: purchase (system) / Admin create
  pending_payment --> active: first invoice paid (system) / Admin activate
  pending_payment --> cancelled
  pending_payment --> expired: Admin
  active --> paused: Admin
  paused --> active: Admin
  active --> cancelled
  paused --> cancelled
  cancelled --> expired: Admin
```

Invoicing on the 1st requires `active` and a Group.
