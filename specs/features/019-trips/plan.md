# Implementation Plan: Bookable Trips to La Ràpita

**Branch**: `sdd/019-trips` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `specs/features/019-trips/spec.md`, approved by the owner in chat on 2026-12-31

## Summary

The Trips page shows trips that the admin publishes. Signed-in clients register one or more people without paying. When the minimum is reached, the trip is confirmed in the same database transaction, and a background worker issues one Bexio invoice per registration and sends the emails. If the minimum is not reached by the decision date, the trip is cancelled without invoices. Admin gets a Trips tab with participants, levels, the WhatsApp list, the club, refunds, requests and travel links.

## Technical Context

**Language/Version**: JavaScript (JSX) on Node 22; TypeScript on Deno for Edge Functions; SQL (Supabase Postgres).
**Primary Dependencies**: existing only: React 18, Vite 7, Tailwind 3, Radix, React Router 6, `@supabase/supabase-js`, `_shared/billing`.
**Storage**: migrations `0045` and `0046` ([data-model.md](./data-model.md)). No files are stored.
**Testing**: Vitest, Deno tests, `tests/sql/`.
**Target Platform**: Vercel and Supabase (Postgres, Edge Functions, pg_cron, pg_net).
**Project Type**: web application.
**Performance Goals**: a registration answers without waiting for Bexio; invoices and emails normally follow within minutes, and pending ones are retried every 15 minutes.
**Constraints**: no Stripe; bank transfer and Bexio; five languages; `/new` only; no new secrets; explicit yes for each migration and deploy.
**Scale/Scope**: about 4 trips a year, up to 16 people each.

No open questions block the plan. Proposals to confirm: [research.md](./research.md) R-06, R-09, R-13.

## Constitution Check

| Principle | Status | How |
|---|---|---|
| I. Understand first | Pass | Camp, clothing, Kids and reconciliation code read (research.md). |
| II. SDD | Pass | Spec approved; this plan stops for approval before tasks. |
| III. Incremental | Pass | Additive. Old `TripsPage.jsx` stays, without a route. Nothing is deleted. |
| IV. Security-first | Pass | RLS on all new tables, writes only by checked RPCs, prices from the database, health information never exported or emailed. |
| IV. `verify_jwt` | Pass | `trip-run` takes no user data and requires the scheduler secret, like `activity-reminders`. `billing-invoice-document` keeps its user check. |
| V. Data integrity | Pass | `0045`, `0046`, forward-only, `numeric`, CHECKs and unique keys. |
| VI. Documentation | Pass | Mermaid state diagram; assumptions marked. |
| VII. Simplicity | Pass | One new Edge Function; no new library. |

Checked again after the design: no violations.

### RLS and Edge Function checklist

- [X] Client A cannot read or change client B's registration, people, refunds or invoice.
- [X] `anon` and `authenticated` cannot write to any new table directly.
- [X] Public RPCs return no personal data, and never list a private trip or open it by slug.
- [X] Every `trip_admin_*` refuses a client; worker RPCs are not executable by `anon` or `authenticated`.
- [X] `trip_register` ignores any price sent and refuses another parent's child.
- [X] Two registrations for the last place: only one is accepted.
- [X] The same submission twice: one registration.
- [X] Two simultaneous `trip-run` calls: one invoice and one email.
- [X] `trip-run` answers 401 without the secret.
- [X] `billing-invoice-document` refuses another client's trip invoice. (By reading; no automated test.)
- [X] Existing documents of lessons, camps, memberships, Kids and clothing still satisfy the extended check and policy.

## Project Structure

### Documentation

```text
specs/features/019-trips/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md
├── contracts/backend.md, contracts/ui.md
├── checklists/requirements.md
└── tasks.md                       # next phase
```

### Source Code

```text
supabase/migrations/0045_f019_trips.sql, 0046_f019_trip_billing.sql
tests/sql/0045_f019_trips.test.sql, 0046_f019_trip_billing.test.sql
supabase/functions/
├── trip-run/index.ts, handler.ts, index.test.ts          # new
├── _shared/trips/trip-copy.ts (+ test)                   # emails and invoice texts
├── _shared/billing/trip-billing.ts (+ test)              # issue, replace, cancel, fee
├── _shared/billing/reconciliation-service.ts (+ test)    # trip branch
├── bexio-reconcile/index.ts
└── billing-invoice-document/index.ts
src/lib/trips.js (+ test)
src/components/trips/                                     # card, registration form, travel help, date request
src/components/admin/TripManagementPanel.jsx              # split by section under admin/trips/
src/pages/new-frontend/NewTripsPage.jsx, NewTripDetailPage.jsx (new)
src/pages/new-frontend/NewPaymentsPage.jsx, NewAdminPage.jsx, NewInvoiceDialog.jsx
src/pages/new-frontend/newContent.js, newTerms.js, uiStrings.js
src/lib/billing.js, src/App.jsx                           # invoice preview, route
```

**Structure Decision**: same single web project and layout as clothing.

## How it fits together

```mermaid
flowchart LR
  C[Client registers] --> R[trip_register: lock, check, save]
  R -->|below minimum| W[Email: nothing to pay yet]
  R -->|minimum reached| K[Trip confirmed]
  K --> T[trip-run]
  S[Every 15 minutes] --> T
  T --> B[Bexio invoice per registration]
  B --> M[Email with invoice]
  B --> L[WhatsApp list to the academy]
  T -->|decision date over| X[Trip cancelled, email, no invoice]
```

## Delivery order

One commit per finished user story.

| Step | What | Stories |
|---|---|---|
| 1 | `0045` with SQL tests, `src/lib/trips.js` | base |
| 2 | Admin: create, publish, drafts for 2027, links | US1 |
| 3 | Public page, journey, new texts and terms | US2, US2b |
| 4 | Registration, withdrawal, "My trips" | US3 |
| 5 | `0046`, billing, `trip-run`, reconciliation, invoice preview, emails | US4 |
| 6 | WhatsApp list and club | US4b |
| 7 | Decision date, cancellation, refunds | US5 |
| 8 | Participants, replacement, medical cancellation, bad weather, export | US6 |
| 9 | Date requests and private trips | US7 |
| 10 | Full checks and pull request, when the owner says so | — |

## Requirements by step

| Requirements | Step | Where |
|---|---|---|
| FR-001 to FR-005, FR-041 | 2 | `trips`, `trip_admin_*` |
| FR-006 to FR-008 | 3 | `trips_public`, trip page |
| FR-030 to FR-034 | 2, 3 | `trip_travel_links`, trip page |
| FR-009 to FR-015, FR-024, FR-035 to FR-037 | 4 | `trip_register`, `trip_withdraw`, "My trips" |
| FR-016 to FR-019, FR-023 | 5 | `trip_register`, `trip-run`, `trip_messages` |
| FR-039, FR-040 | 6 | WhatsApp list, club |
| FR-020, FR-021 | 7 | `trips_apply_deadlines`, `trip_refunds` |
| FR-022, FR-025, FR-038 | 8 | participants, export, weather refund |
| FR-026, FR-027 | 9 | `trip_date_requests`, `share_token` |
| FR-028 | all | RLS and RPC checks |
| FR-029 | 3 | `newTerms.js` |

## Production steps that need an explicit yes

| Step | Effect | Undo |
|---|---|---|
| Apply `0045` | New tables, four drafts, links. Nothing visible | Compensating migration |
| Apply `0046` | Billing tables gain a column; a schedule is added | Unschedule; compensating migration |
| Deploy `bexio-reconcile`, `billing-invoice-document` | They also understand trips; the rest is unchanged | Deploy the previous version |
| Deploy `trip-run` | From here, trips can send emails and issue invoices, but only for published trips with registrations | Unschedule |
| Merge to `main` | New page and terms are public | Revert |
| Publish a trip in Admin | Clients can register | Unpublish, or cancel the trip |

The preview needs `0045` and `0046` applied, because it uses the production database.

## Risks

| Risk | Answer |
|---|---|
| `bexio-reconcile` serves every invoice of the academy | Separate branch for trips; its existing tests must stay unchanged and green |
| Bexio is down when a trip is confirmed | The trip stays confirmed and the page says so; invoice and email are retried; the admin sees the error |
| The adviser disagrees with the legal reading | No trip is published; the spec goes back to the owner |
| April is close: its decision date is 23 March | If the clubs or the adviser are late, start with July |
| CHF 490 may not cover courts, coach travel and stay | The owner checks it before publishing; the price is editable per trip |

## Outside this plan

- A reminder one day before the trip (feature 018 covers lessons and camps only).
- Automatic deletion of health information after the trip. Recommended as a later privacy decision for all activities, not only trips.

## Complexity Tracking

| Item | Why needed | Simpler alternative rejected because |
|---|---|---|
| `trip_messages` | one email per event, also to people without an account | `client_email_deliveries` requires a client profile |
| Lease on registrations | immediate and scheduled runs overlap | without it, two Bexio invoices are possible |
| `trip_refunds` | four refund reasons, sometimes per person | a single amount cannot show which were already paid back |
