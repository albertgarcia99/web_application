# Data model — 013 Kids semester enrolment

Money is `numeric(10,2)`, CHF only. Dates are `date` in Europe/Zurich. Weekday numbering follows `groups.weekday` (0 = Sunday … 6 = Saturday, as in `0024`).

## Reused (not duplicated)

| Table | Use here | Change |
|---|---|---|
| `profiles` | parent (client), role, address, billing data | none |
| `children` (`0014`, `0016`) | the child | none (registration updates its fields for the owner) |
| `groups` (`0024`) | Kids groups, one weekday each | **add** `program text NOT NULL DEFAULT 'adults' CHECK (program IN ('adults','kids'))` |
| `billing_documents`, `billing_operations`, `billing_events`, `notifications_log` | invoices, retries, audit, emails | **add** `kids_enrolment_id uuid` (not unique on `billing_documents`: semester invoice + optional late-fee invoice) and extend exactly-one checks and operation kinds (`0031`) |

## Enumerations (CHECK constraints)

- `programme`: `baby_padel` (3–5), `mini_padel` (5–7), `padel_school` (7–9), `junior_development` (10–12), `junior_pre_competition` (13–16), `competition_team` (10–16), `level_assessment`.
- `experience`: `none`, `under_1_year`, `1_to_2_years`, `over_2_years`, `competitions`.
- `relationship` (guardian): `father`, `mother`, `legal_guardian`.
- `language`: `EN`, `ES`, `DE`, `FR`, `IT`.
- Allowed products (FR-005a): every programme → 60 min with 1 or 2 days; `junior_pre_competition` and `competition_team` → also 90 min and 3 days. Enforced by `kids_product_allowed(programme, duration, days)` used in RPCs and table checks.

## New tables (`0030`)

### `kids_semesters`
| Column | Type | Rule |
|---|---|---|
| id | uuid PK | |
| name | text | unique, e.g. "Spring 2027" |
| starts_on, ends_on | date | `ends_on > starts_on` |
| status | text | `draft` → `open` → `closed` (Admin only) |
| created_at, updated_at, updated_by | | |

Seeded (R17): Autumn 2026 `closed`, Spring 2027 `draft`, Autumn 2027 `draft`, with closures.

### `kids_semester_closures`
`id`, `semester_id`, `starts_on`, `ends_on` (≥ starts_on, inside the semester), `reason_type` (`school_holiday`, `school_free_day`, `public_holiday`, `academy_closure`, `other`), `note` (e.g. "Herbstferien Schule Villmergen"). Overlaps exclude a date once.

### `kids_price_rules`
`id`, `duration_minutes` (60/90), `days_per_week` (1–3), `price_per_session`, `club_share_per_session`, `valid_from`. Seed from 2026-08-01: 60/1 25.00, 60/2 22.50, 60/3 20.00 (club 5.00); 90/1 37.50, 90/2 35.00, 90/3 32.50 (club 7.50).

### `kids_pricing_settings` (single row)
`sibling_pct_second` 5.00 · `sibling_pct_third_plus` 10.00 · `late_fee_pct` 10.00 · `reminder_after_days` 20 · `late_fee_after_days` 30.

### `kids_registrations`
One submission of the form.

| Column | Type | Rule |
|---|---|---|
| id | uuid PK | |
| parent_id | uuid FK profiles | = caller |
| language | text | enumeration |
| guardian_name, guardian_relationship, address, postal_code_city, phone, email | text | required |
| billing_address | text | optional; if set, invoices go there (R15) |
| billing_contact_external_id | text | Bexio contact for `billing_address`, set on first invoice |
| emergency_name, emergency_relationship, emergency_phone | text | required |
| accepted_correct_and_authorised, accepted_conditions, accepted_photo_choice | boolean | all true |
| conditions_version | text | which conditions text was shown |
| signed_name, signed_place | text | required |
| signed_at | timestamptz | server time |
| pdf_path | text | `{parent_id}/{id}.pdf` in bucket `kids-registrations` |
| academy_emailed_at, parent_emailed_at | timestamptz | null until sent; retried |
| created_at | timestamptz | |

### `kids_registration_children`
| Column | Type | Rule |
|---|---|---|
| registration_id, child_id | uuid FK | child owned by `parent_id` |
| full_name, date_of_birth | snapshot | |
| school | text | optional |
| experience | text | enumeration |
| other_sports | text | optional |
| programme | text | enumeration |
| preferred_weekdays | smallint[] | optional, 1–5 |
| duration_minutes, days_per_week | smallint | allowed for the programme |
| has_medical_info | boolean | required |
| medical_details | text | required if `has_medical_info`; Admin + owner only |
| photo_video_consent | boolean | required |

1 to 3 rows per registration.

### `kids_enrolments`
| Column | Type | Rule |
|---|---|---|
| id | uuid PK | |
| semester_id, child_id, parent_id, registration_id | uuid FK | |
| purchase_id | uuid | same for children bought together |
| programme, duration_minutes, days_per_week | | from the registration; Admin may change (FR-010a) |
| start_week | date | a Monday of a counting week |
| price_rule_id, price_per_session, club_share_per_session | | snapshot |
| estimated_sessions, estimated_total | | at purchase |
| sessions, base_amount | | final, at assignment |
| sibling_pct, sibling_amount, sibling_basis (jsonb) | | snapshot at purchase |
| manual_adjustment, manual_adjustment_reason, manual_adjusted_by | | FR-010 |
| total_amount, club_share_amount, academy_share_amount | numeric | final, ≥ 0 |
| status | text | see states |
| invoice_document_id, invoice_issued_at | | semester invoice |
| reminder_sent_at | timestamptz | FR-035 |
| late_fee_document_id, late_fee_amount, late_fee_issued_at | | FR-036 |
| continues_next_semester | boolean | default true |
| created_at, updated_at | | |

Unique: one live enrolment (`status <> 'cancelled'`) per `(child_id, semester_id)`.

### `kids_enrolment_groups`
`enrolment_id`, `group_id` (program `kids`, same duration), `weekday` (copied). Unique `(enrolment_id, weekday)`; count = `days_per_week` before leaving `waiting_group`.

### `kids_enrolment_events`
`enrolment_id`, `event` (`purchased`, `assigned`, `reassigned`, `product_changed`, `invoice_issued`, `reminder_sent`, `late_fee_issued`, `activated`, `adjusted`, `cancelled`, `not_continuing`, `continuing`), `actor` (user id or `system`), `reason`, `details`, `created_at`.

### View `kids_registration_export` (Admin only)
One row per registration child with all registration fields, plus semester, product, start week, status, weekdays and group names, sessions, total, invoice number and paid state. Feeds the spreadsheet (R14).

## States

```mermaid
stateDiagram-v2
  [*] --> waiting_group: purchase (parent)
  waiting_group --> waiting_payment: Admin assigns days, invoice issued
  waiting_group --> cancelled: Admin cancels
  waiting_payment --> active: semester invoice fully paid (once)
  waiting_payment --> cancelled: Admin cancels (invoice cancelled in Bexio first)
  active --> [*]
```

`ended` is shown, not stored: `active` and semester `ends_on < today`. Reminder and late fee are flags on `waiting_payment` enrolments; they do not change the status.

## Functions

| Function | Who | Does |
|---|---|---|
| `kids_product_allowed(programme, duration, days)` | all | FR-005a |
| `kids_semester_calendar(semester_id)` | signed in (open), Admin (all) | teaching dates per weekday, excluded dates with reason |
| `kids_semester_weeks(semester_id)` | same | counting weeks with remaining sessions |
| `kids_quote(...)` | internal | pricing engine (R4) |
| `kids_quote_preview(semester_id, items)` | parent | estimate, no write |
| `kids_purchase(registration_id, semester_id, items)` | parent | enrolments in `waiting_group` |
| `kids_set_continuation(enrolment_id, continues)` | parent | US5 |
| `kids_admin_assign(enrolment_id, group_ids[])` | service role via `kids-admin` | checks, final quote, `waiting_payment` |
| `activate_kids_enrolment(enrolment_id, now)` (`0031`) | service role | once, audited |
| `kids_collection_due(now)` (`0031`) | service role | enrolments due for reminder or fee |

## Access (RLS)

| Data | Parent | Admin | Coach |
|---|---|---|---|
| semesters, closures, price rules, settings | read open semesters and rules | all | read |
| registrations, registration children, PDFs | own (insert only through Edge Function) | all | none |
| enrolments, enrolment groups, events | own, read only | all | none here |
| export view | none | read | none |
| Kids groups | own assigned groups | all | as today |
