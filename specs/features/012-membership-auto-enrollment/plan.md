# Implementation Plan: Automatic Membership enrolment from a purchase

**Branch**: `sdd/012-membership-auto-enrollment` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/features/012-membership-auto-enrollment/spec.md`. Clarifications 1B, 2A and 3A were answered by the product owner on 2026-12-06.

## Summary

Buying an Adult Membership product on `/lessons` creates a Pending Payment Membership without a Group. A database trigger on `bookings` does this. When Bexio reports the first invoice fully paid, the hourly `bexio-reconcile` activates it. The Admin assigns the Group, and from then on the F1.09 job of the 1st and the F1.26 invoicing include it. A late payment gets an invoice for the month already started. Past purchases are listed for one-click enrolment. Details: [research.md](research.md), [data-model.md](data-model.md), [contracts](contracts/membership-auto-enrolment.md), [quickstart.md](quickstart.md).

## Technical Context

**Language/Version**: JavaScript (JSX) with React 18 and Vite 7 on the frontend. Deno with TypeScript for Edge Functions (existing). SQL for Postgres 17.

**Primary Dependencies**: Supabase (Postgres, RLS, pg_cron, PostgREST), Bexio through the existing adapter, Radix/Tailwind UI.

**Storage**: Postgres. One new migration, `0028`.

**Testing**: Vitest (`npm test`), Deno tests (`supabase/functions`), SQL assertions (`tests/sql/0028_…`).

**Target Platform**: Vercel (web), Supabase Edge Functions.

**Project Type**: Web application (SPA plus Supabase backend). There is no own Node server.

**Performance Goals**: Enrolment happens in the purchase transaction. Activation comes at the latest with the next hourly reconcile.

**Constraints**:
- No Stripe or card.
- Money stays `numeric`.
- RLS is least privilege.
- The booking must never fail because of enrolment.
- Production migrations are applied one at a time with explicit permission.

**Scale/Scope**: Tens of members, a handful of products, one Admin panel section.

## Constitution Check

| Principle | Check | Result |
|---|---|---|
| I. Understand before modifying | `0024` guards, reconcile paid branch, `LessonsPage` booking flow and `membership_charge_intents` read in this session | Pass |
| II. SDD | spec → clarify answers → plan; tasks and implementation wait for approval | Pass |
| III. Incremental, backward compatible | Manual F1.09 flow unchanged; new columns default to `manual`; `group_id` nullable only for `origin = 'purchase'` | Pass |
| IV. Security first | Definer functions with empty `search_path`, EXECUTE revoked, Admin RPC checks `is_admin()`, views Admin only, bypass flags are transaction-local and set only inside definer functions | Pass |
| V. Data integrity | Numbered forward migration `0028`; price from `lessons.price_amount` (numeric); `bookings.price` debt not touched | Pass |
| VI. Documentation | research, data model, contracts, quickstart | Pass |
| VII. Simplicity | Database trigger and RPCs instead of new Edge Functions; reuses the reconcile hook pattern used for camps | Pass |
| Legal | Terms must state that a membership purchase starts monthly billing; the product owner checks it | Noted |

**Deviation recorded**: this reverses F1.09 Q1 Option A (catalogue kept separate) for Adult Membership products, by product owner decision on 2026-12-06. F1.09's spec gets a pointer note when this ships.

## Project Structure

### Documentation (this feature)

```text
specs/features/012-membership-auto-enrollment/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/membership-auto-enrolment.md
├── checklists/requirements.md
└── tasks.md              # next phase
```

### Source Code (repository root)

```text
supabase/migrations/0028_f109p2_membership_auto_enrolment.sql      # new
tests/sql/0028_f109p2_membership_auto_enrolment.test.sql           # new
supabase/functions/_shared/billing/reconciliation-service.ts       # onBookingPaid hook
supabase/functions/_shared/billing/reconciliation-service*.test.ts # tests
supabase/functions/bexio-reconcile/index.ts                        # wire RPC
src/lib/memberships.js (+ .test.js)                                # needs-attention, backlog RPC, group assign
src/components/admin/MembershipManagementPanel.jsx                 # badge, group select, needs attention
src/pages/… client membership view                                 # "group to be assigned"
specs/features/011-adult-memberships/spec.md                       # pointer note only
```

**Structure Decision**: The existing web application layout. No new Edge Function. The `/new` frontend needs no change for enrolment, because the trigger covers any booking insert.

## Rollout and dependencies

1. Lint, Vitest, Deno and SQL assertions pass on the developer machine.
2. PR to `origin`, and a Vercel preview for the Admin panel. The preview has no data until step 3.
3. With the product owner's yes, separately for each step:
   - apply `0028` (dry run first);
   - deploy `bexio-reconcile`.
4. The product owner merges the PR.
5. The Admin uses "Needs attention" to enrol past purchases and assign Groups.

## Risks

- **A wrong product flag** (`is_subscription`) creates Memberships for non-membership products. Mitigation: only Pending Payment without a Group, which is never invoiced until the Admin assigns a Group.
- **The trigger blocks a booking.** Mitigation: an exception block plus an `enrol_failed` issue, and a SQL test that forces a failure.
- **A double charge for a late payment.** Mitigation: `ensure_started_month_charge` is idempotent on `(membership_id, period_key)`, and SQL tests cover the purchase and payment months.
- **Timing for January 2027.** This feature will not be live before 19 December. January invoices depend on the Admin activating current members by hand.

## Complexity Tracking

No constitution violations to justify.
