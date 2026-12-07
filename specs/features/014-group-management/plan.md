# Implementation Plan: Group management, first part (F1.08)

**Branch**: `sdd/014-group-management` | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/features/014-group-management/spec.md` (answers 1A, 2A, 3A of 2026-12-07).

## Summary

Add a Groups tab to the Admin panel to create, edit, deactivate and reactivate Groups, with Adults and Kids apart and places taken shown. One migration, `0029`, adds `program`, location, label and ages to `groups`, builds the name in the database, enforces capacity and no-deactivation-with-members, exposes active kids groups to the public, and loads the 23 current Groups. Details: [research.md](research.md), [data-model.md](data-model.md), [contracts](contracts/group-management.md), [quickstart.md](quickstart.md).

## Technical Context

**Language/Version**: JavaScript (JSX), React 18, Vite 7; SQL for Postgres 17.

**Primary Dependencies**: Supabase (Postgres, RLS, PostgREST), Radix/Tailwind UI.

**Storage**: Postgres. One migration, `0029` (013 renumbers to `0030`/`0031`, research R-02).

**Testing**: Vitest; SQL assertions `tests/sql/0029_…`. No Edge Function changes, so no Deno tests.

**Target Platform**: Vercel (web), Supabase.

**Project Type**: Web application (SPA plus Supabase backend).

**Performance Goals**: Tens of groups; lists load in one request.

**Constraints**: Admin-only writes enforced server-side; never delete groups; no change to Memberships billing.

**Scale/Scope**: ~25 groups, one Admin tab, one helper module.

## Constitution Check

| Principle | Check | Result |
|---|---|---|
| I. Understand before modifying | `0024` groups/RLS, `0028` membership guards, Admin tabs, 013 branch overlap read | Pass |
| II. SDD | spec + answers → plan; tasks and implementation wait for approval | Pass |
| III. Incremental, backward compatible | additive columns with defaults; `program` identical to 013's | Pass |
| IV. Security first | definer functions with empty `search_path`; public function returns only non-personal kids-group fields; DELETE revoked | Pass |
| V. Data integrity | forward migration; capacity under a row lock; idempotent seed | Pass |
| VI. Documentation | research, data model, contracts, quickstart | Pass |
| VII. Simplicity | one table, one view, four functions; no Edge Function | Pass |

**Recorded overlap**: 013 planned its own `program` column and Kids groups screen; 014 takes both (R-02). The 013 session was informed.

## Project Structure

```text
specs/features/014-group-management/      spec, plan, research, data-model, contracts, quickstart, tasks (next)
supabase/migrations/0029_f108_group_management.sql   new
tests/sql/0029_f108_group_management.test.sql        new
src/lib/groups.js (+ groups.test.js)                 new: list, save, deactivate, error mapping, labels
src/components/admin/GroupManagementPanel.jsx         new: Adults / Kids lists, form
src/pages/AdminDashboardPage.jsx                      add "Groups" tab
src/lib/memberships.js (+ test)                       listGroups → adult groups with places taken; "group is full"
src/components/admin/MembershipManagementPanel.jsx    show places taken, mark full groups
```

**Structure Decision**: existing layout; panel follows the other `*Panel.jsx`.

## Rollout

1. Lint, Vitest, build on this machine.
2. PR to `origin`; Vercel preview.
3. With the product owner's yes: dry run, apply `0029`, run its SQL assertions.
4. The product owner merges; then assigns Groups to members before 19 December.

## Risks

- **013 does not renumber** → two `0029`. Mitigation: message sent; check before applying.
- **A Membership in a kids group** → refused by the capacity trigger (R-09).
- **Seed run twice** → `WHERE NOT EXISTS` on the slot key.

## Complexity Tracking

No constitution violations to justify.
