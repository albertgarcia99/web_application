# Implementation Plan: Kids semester enrolment bought from the new website

**Branch**: `sdd/013-kids-semester-memberships` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `specs/features/013-kids-semester-memberships/spec.md`

## Summary

Parents fill in the Kids registration form on the new website (same questions as the paper Junior form, siblings in the same form, in the parent's website language) and, in the same flow, choose the semester and start week for each child. The academy receives a PDF of every registration and can download a spreadsheet of all registered children at any time. The academy assigns groups and days; that fixes the exact price (holidays on the child's days removed) and issues one Bexio invoice per child. When the invoice is paid, the enrolment becomes active automatically. A daily job sends one reminder 20 days after the invoice and issues one late fee after a month if it is still unpaid. Pricing (sessions, sibling discount, products allowed per programme) lives in one database function. The calendar is seeded from the official Schule Villmergen plan. The billing path copies the one already used by camps. Because the new website is not on `main` yet, delivery is split: everything that does not need `/new` is built on this branch now (Track A); mounting the parent screens on `/new` waits for the new website to reach `main` (Track B, separate PR). See [research.md](./research.md) R1.

## Technical Context

**Language/Version**: JavaScript (JSX) on Node 22 for the web app; TypeScript on Deno for Edge Functions (existing convention); SQL (Postgres 15, Supabase).
**Primary Dependencies**: React 18, Vite 7, Tailwind 3, Radix, React Router 6, `@supabase/supabase-js`; Edge Functions reuse `_shared/billing` (Bexio adapter, financial service, reconciliation, mailer).
**Storage**: Supabase Postgres + one private Storage bucket `kids-registrations` (PDFs). New tables, seeds and bucket in `0030`, billing columns and the daily job in `0031` ([data-model.md](./data-model.md)).
**Testing**: Vitest (`npm test`), Deno tests for Edge Functions, `tests/sql` assertions per migration. Integration tests auto-skip here.
**Target Platform**: Vercel (web), Supabase (DB, Edge Functions, scheduled `bexio-reconcile`).
**Project Type**: web application (React SPA + Supabase backend), single repository.
**Performance Goals**: a parent completes registration + purchase in under 5 minutes (SC-001); a quote answers in under 1 second for one semester.
**Constraints**: no Stripe; money as `numeric`; legal entity CAG Padel Academy GmbH on invoices; PDF only in Edge Functions (`pdf-lib`, as `generate-invoice-pdf`); five languages; no new secrets except the optional `KIDS_REGISTRATION_EMAIL` (the scheduler reuses `bexio_scheduler_secret`); each migration and each Edge Function deploy needs the person's explicit yes.
**Scale/Scope**: about 100 children per semester, 2 semesters a year, up to 3 children per family.

## Constitution Check

| Principle | Status | How |
|---|---|---|
| I. Understand before modifying | Pass | Code read: children (`0014`/`0016`), groups (`0024`), billing subjects (`0014`/`0025`), camp invoice path, reconciliation, 012 hooks. Discrepancies D1–D6 in the spec. |
| II. SDD | Pass | Spec approved with clarifications; this plan stops for approval before tasks. |
| III. Incremental, backward-compatible | Pass | Additive tables/columns only; `groups.program` defaults to `adults`; existing checks extended, not removed; no change to the current website's purchase flows. |
| IV. Security-first | Pass | RLS on every new table (owner or Admin); writes only through RPC/Edge Functions that check `auth.uid()` / `profiles.role`; Edge Functions `verify_jwt` + `auth.getUser(token)`; medical notes Admin + owner only. RLS verification checklist below. |
| V. Data integrity & migrations | Pass | Two new numbered migrations `0030`, `0031` after `0029_f108_group_management` (feature 014, owns `groups.program`); `numeric(10,2)`; CHECK constraints for statuses and reasons; prices snapshotted on each enrolment. |
| VI. Documentation | Pass | Mermaid state diagram in data-model; assumptions marked in spec. |
| VII. Simplicity | Pass with note | Minimal calendar (dates + closures), no session generator, no F1.21. One pricing function. Admin panel inside the existing dashboard. |
| Stack | Pass | No new framework, no TypeScript in `src/`, PDF stays in Edge Functions/Bexio. |

**RLS / Edge Function verification checklist** (required by the constitution):
- [x] Parent A cannot select, quote, purchase or change continuation for Parent B's children/enrolments (SQL test as two users).
- [x] Parent cannot insert/update `kids_enrolments`, `kids_enrolment_groups`, `kids_enrolment_events` directly.
- [x] Parent cannot read `medical_notes` of another family; coaches cannot read them.
- [x] Non-admin call to `kids-admin` → 403; call without JWT → 401.
- [x] `kids-submit-registration` refuses a `child_id` of another parent and inactive clients.
- [x] Amounts sent by the browser are ignored by `kids_purchase`.
- [x] Adult membership lists and the 1st-of-month charges ignore `program = 'kids'` groups.
- [ ] (policy written in `0030`; not testable in the local database, check in quickstart scenario 5) Bucket `kids-registrations`: a parent reads only `{own id}/…`; Admin reads all; nobody else.
- [x] `kids_registration_export` and medical details: Admin only (plus the owning parent for their own registration).
- [x] `kids-collection-run` refuses calls without the scheduler secret.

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
├── 0030_f118_kids_semesters.sql
└── 0031_f118_kids_billing.sql
tests/sql/
├── 0030_f118_kids_semesters.test.sql
└── 0031_f118_kids_billing.test.sql
supabase/functions/
├── kids-submit-registration/index.ts (+ index.test.ts)
├── kids-admin/index.ts (+ index.test.ts)
├── kids-collection-run/index.ts (+ index.test.ts)   # reminders, late fees, retries
├── bexio-reconcile/index.ts                  # wire activate_kids_enrolment
└── _shared/billing/
    ├── kids-mapper.ts (+ test)
    ├── financial-service.ts                  # + issueInvoiceForKidsEnrolment
    ├── reconciliation-service.ts             # + kids_enrolment_id branch and retry
    ├── mailer.ts                             # + kids emails
    └── ../kids/kids-copy.ts, registration-pdf.ts # 5-language texts, PDF builder
src/lib/kids.js (+ kids.test.js)              # RPC/Edge Function calls, form rules, CSV export builder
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
| 1 | `0030` + pricing/calendar SQL tests | — | no |
| 2 | Admin: semesters, closures, Kids groups (US6) | 1 | Admin only |
| 3 | Registration Edge Function + purchase RPCs + components (US1) | 1 | no (not mounted) |
| 4 | `0031` + assignment, invoice, activation, reminder, late fee (US2, US3) | 1–3 | Admin only (first emails go out only when an Admin assigns) |
| 4b | Registrations list, PDFs and spreadsheet (US7) | 3 | Admin only |
| 5 | Profile section + continuation (US4, US5) | 3 | no (not mounted) |
| 6 | **Track B**: new website on `main` (separate PR) | — | yes, when merged |
| 7 | Mount Kids screens on `/new` + texts | 5, 6 | yes |

Target: steps 1–5 ready and migrations applied (with permission) before 19 December, so the Admin can prepare spring 2027 and its groups; steps 6–7 by early January.

## Production steps that will need an explicit yes

1. Apply `0030` (new tables and functions; additive; undo = compensating migration).
2. Apply `0031` (billing columns and checks; additive).
3. Deploy `kids-submit-registration`, `kids-admin`, `kids-collection-run` (new) and redeploy `bexio-reconcile`. Effect for customers: Kids invoices go out only when an Admin assigns days; reminders and late fees only for those invoices.
4. Optional: set `KIDS_REGISTRATION_EMAIL` if the academy email is not `info@agcpadel.com`.

## Complexity Tracking

| Item | Why needed | Simpler alternative rejected because |
|---|---|---|
| Two delivery tracks | `/new` is not on `main` and conflicts with it | building on the `/new` branch would mix two big unreviewed changes in one PR |
| Separate `kids_enrolment_groups` table | a 2- or 3-day child has 2–3 one-weekday groups | widening `groups` to several weekdays would change F1.09 |
