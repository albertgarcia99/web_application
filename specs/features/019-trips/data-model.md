# Data Model: Bookable Trips (019)

Two additive migrations: `0045_f019_trips.sql` (trips, registrations, requests, links, RPCs) and `0046_f019_trip_billing.sql` (billing subject, worker RPCs, schedule). Money is `numeric(10,2)`. "Today" is the date in `Europe/Zurich`.

## `trips`

| Field | Rule |
|---|---|
| `id`, `slug` (unique), `share_token` (random uuid, unique) | `share_token` opens private trips |
| `name` | required |
| `arrival_date`, `departure_date` | departure after arrival |
| `training_dates` date[] | at least one, all between arrival and departure |
| `training_start/end`, `match_start/end` | end after start |
| `small_club`, `large_club`, `covered_club` | the first two are required to publish |
| `small_club_max` | default 8 |
| `final_club` | null until confirmed; `small` or `large` |
| `price_amount` | > 0, default 490 |
| `max_places`, `min_places` | defaults 16 and 8; `0 < min ≤ max` |
| `decision_date`, `closing_date` | defaults: arrival − 28 and − 14; closing ≤ arrival − 8; decision ≤ closing |
| `practical_info`, `emergency_contact` | the contact is required to publish |
| `is_private` | default false |
| `published_at`, `confirmed_at`, `confirmed_by`, `cancelled_at`, `cancel_reason` | `confirmed_by` null = automatic |
| `withdraw_until` | end of the period opened by an important change (R-09) |
| `created_at`, `updated_at` | |

After the first registration, `decision_date` cannot move later and `min_places` cannot rise (FR-004). Lowering `max_places` below the count is allowed. A trip with registrations cannot be deleted.

### States (derived, not stored)

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Open: publish
  Open --> Draft: unpublish
  Open --> Confirmed: minimum reached, or by the admin
  Open --> Cancelled: decision date over, or by the admin
  Confirmed --> Cancelled: by the admin
  Confirmed --> Finished: departure date over
```

Public label, first that applies: *Cancelled*, *Full*, *Closed*, *Confirmed*, *Open*. A trip leaves the public page after its departure date.

## `trip_registrations`

| Field | Rule |
|---|---|
| `id`, `trip_id`, `client_id` | FK `RESTRICT` |
| `submission_key` uuid | unique with `client_id`; a repeated submission returns the first registration |
| `language` | EN, ES, DE, FR, IT |
| `unit_price`, `total_amount` | fixed when registering; total = unit × active participants |
| `terms_version`, `accepted_at`, `accepted_min_places`, `accepted_decision_date` | FR-014 |
| `cancelled_at`, `cancel_reason` | `withdrawn`, `trip_cancelled`, `medical`, `change_rejected` |
| `invoice_version`, `invoice_document_id`, `invoice_due_date` | |
| `fee_document_id` | reminder fee invoice |
| `worker_lease_until`, `invoice_error` | lease and last error shown to the admin |

Paid or unpaid comes from the linked `billing_documents.status`. A client may make a second registration for more people on the same trip.

## `trip_participants`

`id`, `registration_id`, `trip_id`, `child_id` (nullable, FK `RESTRICT`), `first_name`, `last_name`, `date_of_birth`, `phone` (nullable for minors), `playtomic_level numeric(3,2)` 0–7 **or** `level_band` (`beginner`, `intermediate`, `advanced`), exactly one of them; `health_info`, `whatsapp_consent` (default false), `responsible_name`, `responsible_phone`, `responsible_stays` , `cancelled_at`, `cancel_reason`.

- Phones match `^\+[1-9][0-9]{7,14}$`.
- Under 18 on `arrival_date`: the three responsible-adult fields are required. Adults: `phone` is required.
- Unique among active participants: `(trip_id, lower(first_name), lower(last_name), date_of_birth)`.

## `trip_companions`

`id`, `registration_id`, `full_name`. No place, no price.

## `trip_refunds`

`id`, `registration_id`, `participant_id` (nullable), `amount` > 0, `reason` (`trip_cancelled`, `medical`, `change_rejected`, `weather`), `created_at`, `done_at`, `done_by`. Unique `source_key`, so a retry does not create a second refund.

## `trip_messages`

`id`, `trip_id`, `registration_id`, `request_id`, `kind`, `audience` (`client`, `academy`, `requester`), `payload jsonb`, `dedupe_key` (unique), `status` (`pending`, `sending`, `sent`, `failed`, `skipped`), `attempts`, `next_attempt_at`, `lease_until`, `last_error`, `sent_at`.

| Kind | To | When |
|---|---|---|
| `registered` | client | registration on an unconfirmed trip |
| `confirmed` | client | confirmation, or registration on a confirmed trip; waits for the invoice, attached as PDF |
| `club` | client | the admin confirms the final club |
| `changed` | client | dates, club or times change |
| `cancelled` | client | the trip is cancelled |
| `withdrawn` | client | the client withdraws, or the admin cancels a participant |
| `invoice_replaced` | client | a new invoice after a medical cancellation |
| `reminder_fee` | client | reminder fee invoice |
| `minimum_warning` | academy | 7 days before the decision date, if not confirmed |
| `club_proposal` | academy | registration closed |
| `whatsapp_list` | academy | confirmed and all invoices issued |
| `whatsapp_new` | academy | later registration or replacement with consent |
| `date_request` | academy | new request |
| `date_request_answer` | requester | accepted (with the private link) or declined |

## `trip_date_requests`

`id`, `name`, `email`, `phone`, `preferred_dates`, `group_size`, `level`, `message`, `language`, `status` (`new`, `accepted`, `declined`), `trip_id` (nullable), `created_at`, `decided_at`.

## `trip_travel_links`

`id`, `category` (`hotel`, `flight`, `car`, `insurance`), `name`, `note`, `url` (must start with `https://`), `position`, `is_visible`. Loaded with the list in the spec.

## Changes to existing tables (`0046`)

- `billing_documents`, `billing_events`: new nullable column `trip_registration_id`.
- `billing_documents_exactly_one_subject_check` and the owner-read policy also include trips. Existing values stay valid.
- `billing_documents.api_reference` unique for trips. A registration can have several documents (replaced invoice, fee).

## Access

| Data | Visitor | Client | Admin |
|---|---|---|---|
| Published trips, places left, links | read, by RPC without personal data | same | read and write by RPC |
| Registrations, participants, companions, refunds | no | own, read | read and write by RPC |
| Health information | no | own | read; never exported or emailed |
| Date requests | create by RPC | create by RPC | read and answer |
| Messages | no | no | read by RPC |

RLS is on for every new table. `authenticated` and `anon` have no direct `INSERT`, `UPDATE` or `DELETE`.
