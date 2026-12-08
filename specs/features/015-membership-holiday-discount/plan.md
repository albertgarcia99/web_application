# Implementation Plan: Holiday discount on the monthly adult membership invoice

**Branch**: `sdd/015-membership-holiday-discount` | **Date**: 2026-12-08 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/features/015-membership-holiday-discount/spec.md`

## Summary

Adult members pay less in months where their Group's weekday falls on an adult no-class day. A new Admin-only table `adult_no_class_days` (pre-filled with the 2027 Aargau/Bremgarten holidays) feeds a new SQL helper `membership_month_quote`; the two functions that create `month` charge intents use it to store the discounted `amount` plus the breakdown (`full_amount`, `discount_amount`, `sessions_in_month`, `missed_sessions`, `missed_dates`). Everything downstream (period intents, Bexio, email, reminder, digest, 10 % fee) already reads `amount`. The Bexio mapper adds a negative "Holiday discount" line when there is a discount. A new Admin tab manages the days in both websites; the Admin collections list and the member payments list show the breakdown. Details: [research.md](./research.md).

## Technical Context

**Language/Version**: JavaScript (JSX) on React 18 + Vite 7 (frontend); TypeScript on Deno for Edge Functions (existing); PL/pgSQL on Supabase Postgres.

**Primary Dependencies**: Supabase JS client, Radix/shadcn UI primitives already in `src/components/ui`, Tailwind 3. No new packages.

**Storage**: Supabase Postgres. One new table, five new columns on `membership_charge_intents`, one new function, two replaced functions. Money `numeric(10,2)`.

**Testing**: Vitest (`npm test`), ESLint (`npm run lint`), Deno tests in `supabase/functions/`, SQL assertions in `tests/sql/`.

**Target Platform**: Vercel (frontend), Supabase (DB + Edge Functions).

**Project Type**: Web application (SPA + Supabase backend).

**Performance Goals**: Monthly job for ~25–100 Memberships; the quote is a per-Membership query over ≤ 31 dates. No measurable impact.

**Constraints**: Must be applied and deployed before about 00:05 Zurich on 1 January 2027 to affect the January invoices; the person is away 19–27 December. Every migration and deploy needs the person's explicit yes. No Stripe, no TypeScript in `src/`.

**Scale/Scope**: 25 active members on 1 January 2027; ~10 no-class days per year.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Understand before modifying | Read `0024`, `0025`, `0028`, `0029`, `0030`, `membership-store.ts`, `financial-service.ts`, `membership-mapper.ts`, Admin pages and payment screens; discrepancies listed in spec | Pass |
| II. SDD | spec + clarify approved; this plan waits for approval; implement on `sdd/015-membership-holiday-discount` | Pass |
| III. Incremental, backward-compatible | New columns have defaults; old rows untouched; months without no-class days behave exactly as today (FR-007); nothing deleted | Pass |
| IV. Security-first | Admin-only RLS on the new table; lock enforced by trigger, not only UI; new function service-role only; no secrets; Edge Function auth unchanged | Pass |
| V. Data integrity & migrations | One new forward migration; `numeric(10,2)`; CHECK constraints for reason and amount consistency; no unrelated schema debt touched | Pass |
| VI. Documentation | Confirmed vs assumed marked in spec/research; Mermaid not needed | Pass |
| VII. Simplicity | No Edge Function for CRUD; one SQL helper reused by both charge paths; no session engine | Pass |
| Quality gate | lint + Vitest + Deno + SQL assertions; no browser walkthrough by the agent | Pass |
| RLS / Edge contract change → written verification checklist | [quickstart.md](./quickstart.md) and [contracts/backend.md](./contracts/backend.md) | Pass |

Post-design re-check: no violations. Complexity Tracking is empty.

## Design

### Database (migration `0033_f117_membership_holiday_discount.sql`, number provisional)

1. Create `adult_no_class_days` + RLS + seed 2027 rows ([data-model.md](./data-model.md)).
2. Create `guard_adult_no_class_day()` + trigger (after the seed).
3. Add breakdown columns + consistency CHECK to `membership_charge_intents`.
4. Create `membership_month_quote(uuid, date)`.
5. `CREATE OR REPLACE` `create_membership_charges(date)` and `ensure_started_month_charge(uuid, date)` from the `0028` bodies, changing only the `month` insert.
6. Grants/revokes as in `0028`.

Not reversible by rollback; compensation = a later migration restoring the `0028` function bodies (the new columns and table can stay unused). If the migration fails, Postgres rolls it back as one transaction and production keeps the current behaviour (full price).

### Edge Function `membership-collection-run`

- `_shared/billing/financial-service.ts`: `createMembershipInvoiceRepo().getIntent` embeds `membership_charge_intents(full_amount,discount_amount,sessions_in_month,missed_sessions,missed_dates)` and passes the fields into the row.
- `_shared/billing/membership-mapper.ts`: two lines when discounted; exported helper `holidayDiscountText(dates, missed, sessions)`.
- No change in `handler.ts`, `serve.ts`, notices or reminders.

### Frontend (both websites share the Admin and the payments section)

- `src/lib/adultNoClassDays.js`: `listNoClassDays`, `saveNoClassDay`, `deleteNoClassDay`, `isMonthLocked(dateIso, now)`, `NO_CLASS_REASONS`, `friendlyError`.
- `src/components/admin/AdultNoClassDaysPanel.jsx` + tab in `AdminDashboardPage.jsx` and `NewAdminPage.jsx` ([contracts/admin-ui.md](./contracts/admin-ui.md)).
- `src/lib/membershipCollection.js`: extend both selects with the charge-intent embed; `formatDiscountLine`.
- Breakdown line in `MembershipCollectionsPanel.jsx`, `MembershipCollectionSection.jsx` and the inline list in `PaymentsPage.jsx`.

### User stories → commits

- **US2 (P1)** Admin list: table, RLS, lock trigger, 2027 seed + lib + panel + tabs + Vitest. Goes first because US1 reads the table.
- **US1 (P1)** discount on the invoice: columns, quote, replaced charge functions + SQL tests + mapper/repo + Deno tests.
- **US3 (P2)** breakdown on screens.

The migration is one file; US2's commit creates it and US1's commit extends it.

## Project Structure

### Documentation (this feature)

```text
specs/features/015-membership-holiday-discount/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── backend.md
│   └── admin-ui.md
├── checklists/requirements.md
└── tasks.md            # next phase
```

### Source Code (repository root)

```text
supabase/
├── migrations/0033_f117_membership_holiday_discount.sql      # new
└── functions/
    ├── _shared/billing/membership-mapper.ts                  # changed
    ├── _shared/billing/membership-mapper.test.ts             # changed
    ├── _shared/billing/financial-service.ts                  # changed (membership repo)
    └── _shared/billing/financial-service.membership.test.ts  # changed
tests/sql/0033_f117_membership_holiday_discount.test.sql      # new
src/
├── lib/adultNoClassDays.js (+ .test.js)                      # new
├── lib/membershipCollection.js (+ .test.js)                  # changed
├── components/admin/AdultNoClassDaysPanel.jsx                # new
├── components/admin/MembershipCollectionsPanel.jsx           # changed
├── components/payments/MembershipCollectionSection.jsx       # changed
├── pages/AdminDashboardPage.jsx                              # changed (tab)
├── pages/new-frontend/NewAdminPage.jsx                       # changed (tab)
└── pages/PaymentsPage.jsx                                    # changed (inline list)
```

**Structure Decision**: Existing single SPA + Supabase layout; no new folders besides the feature spec folder.

## Rollout and timing

| When | What | Needs |
|---|---|---|
| Before 19 Dec | lint/tests green → PR to `albertgarcia99/web_application` → preview | person's yes for PR |
| Before 19 Dec | Install CLI, `migration list`, apply migration, run SQL assertions | person's explicit yes (migration) |
| Before 19 Dec | Deploy `membership-collection-run` | person's explicit yes (deploy) |
| Any time before 31 Dec 23:05 UTC | Merge PR to `main` (screens live) | the person merges |
| 1 Jan 2027 | Charges + invoices with discount | — |

Order matters: the migration can go first (the current Edge Function still issues one line with the discounted total — correct amount, no explanatory line). Deploying the Edge Function before the migration would break the `getIntent` embed, so **migration first, then deploy**. The screens only need the migration.

## Complexity Tracking

No violations.
