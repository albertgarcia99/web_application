# Data model — 013 Kids semester enrolment

Money is `numeric(10,2)`, CHF only. Dates are `date` in Europe/Zurich. Weekday numbering follows `groups.weekday` (0 = Sunday … 6 = Saturday, as in `0024`).

## Reused (not duplicated)

| Table | Use here | Change |
|---|---|---|
| `profiles` | parent (client), role, billing data | none |
| `children` (`0014`, `0016`) | the child | none (registration updates its fields through the owner) |
| `groups` (`0024`) | Kids groups, one weekday each | **add** `program text NOT NULL DEFAULT 'adults' CHECK (program IN ('adults','kids'))` |
| `billing_documents`, `billing_operations`, `billing_events`, `notifications_log` | invoice, retries, audit, emails | **add** `kids_enrolment_id uuid` + extend exactly-one checks and operation kinds (`0030`) |

## New tables (`0029`)

### `kids_semesters`
| Column | Type | Rule |
|---|---|---|
| id | uuid PK | |
| name | text | 1–80 chars, unique (e.g. "Spring 2027") |
| starts_on, ends_on | date | `ends_on > starts_on` |
| status | text | `draft` → `open` → `closed` (Admin only) |
| created_at, updated_at, updated_by | | |

Only one semester sells at a time is **not** enforced: two may be `open` (current and next).

### `kids_semester_closures`
| Column | Type | Rule |
|---|---|---|
| id | uuid PK | |
| semester_id | uuid FK | |
| starts_on, ends_on | date | `ends_on ≥ starts_on`, inside the semester |
| reason_type | text | `school_holiday`, `public_holiday`, `academy_closure`, `other` |
| note | text | optional, e.g. "Herbstferien Villmergen" |

Overlapping closures exclude a date once (the calendar function uses `DISTINCT`).

### `kids_price_rules`
Six seeded rows; configuration, never edited in screens by parents.

| Column | Type |
|---|---|
| id | uuid PK |
| duration_minutes | smallint (60, 90) |
| days_per_week | smallint (1–3) |
| price_per_session | numeric(10,2) |
| club_share_per_session | numeric(10,2) |
| valid_from | date |

Seed (valid from 2026-08-01): 60/1 25.00 club 5.00 · 60/2 22.50 · 60/3 20.00 · 90/1 37.50 club 7.50 · 90/2 35.00 · 90/3 32.50.

### `kids_pricing_settings` (single row)
`sibling_pct_second` 5.00 · `sibling_pct_third_plus` 10.00 · `free_first_class` true.

### `kids_registrations`
One submission of the registration form.

| Column | Type | Rule |
|---|---|---|
| id | uuid PK | |
| parent_id | uuid FK profiles | = `auth.uid()` |
| guardian_snapshot | jsonb | name, phone, email, address at submit |
| emergency_name, emergency_phone | text | required |
| terms_accepted_at | timestamptz | required |
| academy_emailed_at | timestamptz | null until the academy email is sent (retry if null) |
| created_at | timestamptz | |

### `kids_registration_children`
| Column | Type | Rule |
|---|---|---|
| registration_id | uuid FK | |
| child_id | uuid FK children | child owned by `parent_id` |
| child_snapshot | jsonb | name, date of birth, experience at submit |
| training_notes | text | informative only |
| medical_notes | text | Admin + owner only |
| photo_video_consent | boolean | required yes/no |

1 to 3 rows per registration.

### `kids_enrolments`
One child in one semester with one product.

| Column | Type | Rule |
|---|---|---|
| id | uuid PK | |
| semester_id | uuid FK | semester `open` at purchase |
| child_id | uuid FK children ON DELETE RESTRICT | |
| parent_id | uuid FK profiles | owner |
| registration_id | uuid FK | consent and terms come from here |
| purchase_id | uuid | same value for children bought together |
| duration_minutes, days_per_week | smallint | the product |
| start_week | date | a Monday of a counting week |
| price_rule_id | uuid FK | rule used |
| price_per_session, club_share_per_session | numeric | snapshot |
| estimated_sessions, estimated_total | numeric/int | at purchase |
| sessions | int | final, set at assignment |
| base_amount | numeric | sessions × price |
| first_class_deduction | numeric | 0 or one session |
| sibling_pct, sibling_amount | numeric | snapshot, with `sibling_basis` jsonb (which siblings counted) |
| manual_adjustment, manual_adjustment_reason, manual_adjusted_by | | FR-010 |
| total_amount, club_share_amount, academy_share_amount | numeric | final, ≥ 0 |
| status | text | see states |
| continues_next_semester | boolean | default true; parent sets false (US5) |
| created_at, updated_at | | |

Unique: one live enrolment (`status <> 'cancelled'`) per `(child_id, semester_id)` (FR-016).

### `kids_enrolment_groups`
`enrolment_id`, `group_id` (program `kids`, duration = enrolment duration), `weekday` (copied from the group). Unique `(enrolment_id, weekday)`. Count must equal `days_per_week` before leaving `waiting_group`.

### `kids_enrolment_events`
Audit: `enrolment_id`, `event` (`purchased`, `assigned`, `reassigned`, `invoice_issued`, `activated`, `adjusted`, `cancelled`, `not_continuing`, `continuing`), `actor` (user id or `system`), `reason`, `details` jsonb, `created_at`.

## States

```mermaid
stateDiagram-v2
  [*] --> waiting_group: purchase (parent)
  waiting_group --> waiting_payment: Admin assigns days + invoice issued
  waiting_group --> cancelled: Admin cancels
  waiting_payment --> active: invoice fully paid (reconciliation, once)
  waiting_payment --> cancelled: Admin cancels (after cancelling the invoice in Bexio)
  active --> [*]
```

`ended` is shown, not stored: an `active` enrolment whose semester `ends_on < today`. If the invoice cannot be created, the enrolment stays `waiting_payment` with a pending `kids_invoice_issue` operation that the reconciliation job retries; the Admin list shows it.

## Functions (`0029` unless noted)

| Function | Who | Returns / does |
|---|---|---|
| `kids_semester_calendar(semester_id)` | anyone signed in, open semesters; Admin all | teaching dates per weekday, excluded dates with reason |
| `kids_semester_weeks(semester_id)` | same | Mondays of counting weeks, with remaining-session counts |
| `kids_quote(semester_id, items, weekdays?)` | internal | the pricing engine (research R4) |
| `kids_quote_preview(semester_id, items)` | parent | estimate for own children, no write |
| `kids_purchase(registration_id, semester_id, items)` | parent | creates enrolments in `waiting_group` |
| `kids_set_continuation(enrolment_id, continues)` | parent | US5 |
| `kids_admin_assign(enrolment_id, group_ids[])` | service role (via `kids-admin`) | checks, final quote, `waiting_payment` |
| `activate_kids_enrolment(enrolment_id, now)` (`0030`) | service role | `waiting_payment` → `active`, once, audited |

## Access (RLS)

| Table | Parent | Admin | Coach |
|---|---|---|---|
| semesters, closures, price rules, settings | read open semesters, rules | all | read |
| registrations, registration children | own rows (read, insert through Edge Function) | all | none |
| enrolments, enrolment groups, events | own rows read only; writes only through RPCs | all | none in this feature |
| groups with `program = 'kids'` | own assigned groups (existing member-read policy extended to Kids enrolments) | all | as today |

Medical notes never leave `kids_registration_children` except in the academy email (R6).
