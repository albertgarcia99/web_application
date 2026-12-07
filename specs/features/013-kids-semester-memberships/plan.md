# Implementation Plan: Kids semester enrolment bought from the new website

**Branch**: `sdd/013-kids-semester-memberships` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `specs/features/013-kids-semester-memberships/spec.md`

## Summary

Parents fill in the Kids registration form on the new website and, in the same flow, buy a semester package (60/90 min × 1/2/3 days) for each child, starting from a chosen week. The academy assigns groups and days; that fixes the exact price (holidays on the child's days removed) and issues one Bexio invoice per child. When the invoice is paid, the enrolment becomes active automatically. Pricing (sessions, first free class, sibling discount) lives in one database function. The billing path copies the one already used by camps. Because the new website is not on `main` yet, delivery is split: everything that does not need `/new` is built on this branch now (Track A); mounting the parent screens on `/new` waits for the new website to reach `main` (Track B, separate PR). See [research.md](./research.md) R1.

## Technical Context

**Language/Version**: JavaScript (JSX) on Node 22 for the web app; TypeScript on Deno for Edge Functions (existing convention); SQL (Postgres 15, Supabase).
**Primary Dependencies**: React 18, Vite 7, Tailwind 3, Radix, React Router 6, `@supabase/supabase-js`; Edge Functions reuse `_shared/billing` (Bexio adapter, financial service, reconciliation, mailer).
**Storage**: Supabase Postgres. New tables in `0029`, billing columns in `0030` ([data-model.md](./data-model.md)).
**Testing**: Vitest (`npm test`), Deno tests for Edge Functions, `tests/sql` assertions per migration. Integration tests auto-skip here.
**Target Platform**: Vercel (web), Supabase (DB, Edge Functions, scheduled `bexio-reconcile`).
**Project Type**: web application (React SPA + Supabase backend), single repository.
**Performance Goals**: a parent completes registration + purchase in under 5 minutes (SC-001); a quote answers in under 1 second for one semester.
**Constraints**: no Stripe; money as `numeric`; legal entity CAG Padel Academy GmbH on invoices; no new secrets except the optional `KIDS_REGISTRATION_EMAIL`; each migration and each Edge Function deploy needs the person's explicit yes.
**Scale/Scope**: about 100 children per semester, 2 semesters a year, up to 3 children per family.

## Constitution Check

| Principle | Status | How |
|---|---|---|
| I. Understand before modifying | Pass | Code read: children (`0014`/`0016`), groups (`0024`), billing subjects (`0014`/`0025`), camp invoice path, reconciliation, 012 hooks. Discrepancies D1–D6 in the spec. |
| II. SDD | Pass | Spec approved with clarifications; this plan stops for approval before tasks. |
| III. Incremental, backward-compatible | Pass | Additive tables/columns only; `groups.program` defaults to `adults`; existing checks extended, not removed; no change to the current website's purchase flows. |
| IV. Security-first | Pass | RLS on every new table (owner or Admin); writes only through RPC/Edge Functions that check `auth.uid()` / `profiles.role`; Edge Functions `verify_jwt` + `auth.getUser(token)`; medical notes Admin + owner only. RLS verification checklist below. |
| V. Data integrity & migrations | Pass | Two new numbered migrations `0029`, `0030` after production head `0028`; `numeric(10,2)`; CHECK constraints for statuses and reasons; prices snapshotted on each enrolment. |
| VI. Documentation | Pass | Mermaid state diagram in data-model; assumptions marked in spec. |
| VII. Simplicity | Pass with note | Minimal calendar (dates + closures), no session generator, no F1.21. One pricing function. Admin panel inside the existing dashboard. |
| Stack | Pass | No new framework, no TypeScript in `src/`, PDF stays in Edge Functions/Bexio. |

**RLS / Edge Function verification checklist** (required by the constitution):
- [ ] Parent A cannot select, quote, purchase or change continuation for Parent B's children/enrolments (SQL test as two users).
- [ ] Parent cannot insert/update `kids_enrolments`, `kids_enrolment_groups`, `kids_enrolment_events` directly.
- [ ] Parent cannot read `medical_notes` of another family; coaches cannot read them.
- [ ] Non-admin call to `kids-admin` → 403; call without JWT → 401.
- [ ] `kids-submit-registration` refuses a `child_id` of another parent and inactive clients.
- [ ] Amounts sent by the browser are ignored by `kids_purchase`.
- [ ] Adult membership lists and the 1st-of-month charges ignore `program = 'kids'` groups.

## Project Structure

### Documentation (this feature)

```text
specs/features/013-kids-semester-memberships/
├── spec.md
├── plan.md              # this file
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── backend.md       # RPCs, Edge Functions, billing, emails
│   └── ui.md            # parent and Admin screens
├── checklists/requirements.md
└── tasks.md             # next phase (speckit-tasks)
```

### Source Code (repository root)

```text
supabase/migrations/
├── 0029_f118_kids_semesters.sql
└── 0030_f118_kids_billing.sql
tests/sql/
├── 0029_f118_kids_semesters.test.sql
└── 0030_f118_kids_billing.test.sql
supabase/functions/
├── kids-submit-registration/index.ts (+ index.test.ts)
├── kids-admin/index.ts (+ index.test.ts)
├── bexio-reconcile/index.ts                  # wire activate_kids_enrolment
└── _shared/billing/
    ├── kids-mapper.ts (+ test)
    ├── financial-service.ts                  # + issueInvoiceForKidsEnrolment
    ├── reconciliation-service.ts             # + kids_enrolment_id branch and retry
    └── mailer.ts                             # + kids emails
src/lib/kids.js (+ kids.test.js)              # RPC/Edge Function calls, formatting only
src/components/kids/
├── KidsRegistrationForm.jsx
├── KidsPurchaseStep.jsx
└── KidsEnrolmentsSection.jsx
src/components/admin/KidsAdminPanel.jsx       # + tab in AdminDashboardPage.jsx
src/pages/new-frontend/                        # Track B only, after /new is on main
├── NewKidsRegisterPage.jsx                    # new route /new/kids/register
├── NewKidsPage.jsx, NewProfilePage.jsx, NewChildrenPage.jsx, newContent.js  # mount + texts
```

**Structure Decision**: existing single web project. Shared parent components live in `src/components/kids/` so the `/new` pages only mount them; the Admin panel follows the existing `src/components/admin/*Panel.jsx` pattern.

## Delivery order

| Step | What | Depends on | Visible to customers? |
|---|---|---|---|
| 1 | `0029` + pricing/calendar SQL tests | — | no |
| 2 | Admin: semesters, closures, Kids groups (US6) | 1 | Admin only |
| 3 | Registration Edge Function + purchase RPCs + components (US1) | 1 | no (not mounted) |
| 4 | `0030` + assignment, invoice, activation (US2, US3) | 1–3 | Admin only |
| 5 | Profile section + continuation (US4, US5) | 3 | no (not mounted) |
| 6 | **Track B**: new website on `main` (separate PR) | — | yes, when merged |
| 7 | Mount Kids screens on `/new` + texts | 5, 6 | yes |

Target: steps 1–5 ready and migrations applied (with permission) before 19 December, so the Admin can prepare spring 2027 and its groups; steps 6–7 by early January.

## Production steps that will need an explicit yes

1. Apply `0029` (new tables and functions; additive; undo = compensating migration).
2. Apply `0030` (billing columns and checks; additive).
3. Deploy `kids-submit-registration`, `kids-admin` (new) and redeploy `bexio-reconcile` (activates Kids enrolments; starts sending Kids invoices only when an Admin assigns days).
4. Optional: set `KIDS_REGISTRATION_EMAIL` if the academy email is not `info@agcpadel.com`.

## Complexity Tracking

| Item | Why needed | Simpler alternative rejected because |
|---|---|---|
| Two delivery tracks | `/new` is not on `main` and conflicts with it | building on the `/new` branch would mix two big unreviewed changes in one PR |
| Separate `kids_enrolment_groups` table | a 2- or 3-day child has 2–3 one-weekday groups | widening `groups` to several weekdays would change F1.09 |
