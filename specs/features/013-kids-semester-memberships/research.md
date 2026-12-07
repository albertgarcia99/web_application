# Research — 013 Kids semester enrolment

All findings checked against `origin/main` at `be71c5a` (PR #4, feature 012, merged) on 2026-12-07.

## R1. Where the new website is

- **Finding**: `/new` (pages under `src/pages/new-frontend/`) exists only on branch `sdd/new-frontend-content`. That branch is 69 commits ahead of its base `bb6c3d2` and does **not** contain F1.09, F1.26, 012, nor the camp fixes #83–#85. Merging it as-is would conflict (`AdminDashboardPage.jsx`, `PaymentsPage.jsx`, `SupabaseAuthContext.jsx`, 011 files) and would show the "Main/New" switcher and other changes on the current website (sibling note `revision-frontend-new.md`).
- **Decision**: Split delivery in two tracks.
  1. **Track A (this branch, from `main`)**: everything that does not need `/new`: migrations, pricing, Edge Functions, `src/lib/kids.js`, the Admin "Kids" panel in the existing Admin dashboard (which `/new/admin` reuses), and the parent components (`src/components/kids/…`), written so that a `/new` page only has to mount them.
  2. **Track B (prerequisite, separate PR)**: bring `/new` onto `main` (rebase `sdd/new-frontend-content` on current `main`, resolve conflicts, decide whether the switcher is visible). Then the last stories of 013 mount the Kids components in `NewKidsPage`, `NewProfilePage` and `NewChildrenPage`.
- **Rationale**: Track A can be built, tested and even merged now without changing what customers see. The January goal only depends on Track B landing before the semester opens for sale.
- **Alternatives rejected**: building 013 on top of `sdd/new-frontend-content` (couples two large unreviewed changes in one PR, inherits its conflicts); building the purchase on the current website (forbidden by FR-018).

## R2. Groups for Kids

- **Finding**: `public.groups` (migration `0024`) has **one weekday** per group, `start_time`, `end_time`, `capacity`, `is_active`. There is no Group create/edit screen (F1.08 owns it; `src/lib/memberships.js` only lists groups). Groups are read by Admins and, since `0024`, by members of the group.
- **Decision**: A Kids enrolment of "N days a week" is assigned **N groups on N different weekdays** (one row per group in `kids_enrolment_groups`). Add `groups.program` (`'adults'` default, or `'kids'`) so Kids groups do not appear in adult lists and vice versa. The duration (60/90) is derived from `end_time − start_time`, not stored twice. The Kids Admin panel gets a small "Kids groups" form (create/edit/deactivate, program fixed to `kids`), because without it no Kids group can exist.
- **Alternatives rejected**: a separate `kids_groups` table (duplicates Group logic, issue #23 forbids it); a multi-weekday group (changes F1.09's model).

## R3. Billing path

- **Finding**: camps already do "one invoice per registration through Bexio, confirmed by the reconciliation job": `issueInvoiceForCampRegistration` in `_shared/billing/financial-service.ts`, mapper `camp-mapper.ts`, `billing_documents.camp_registration_id`, operation kind `camp_invoice_issue` with retry, and `reconciliation-service.ts` confirming `camp_registration_id` documents and calling `onCampConfirmed`. `billing_documents_exactly_one_subject_check` (last set by `0025`) allows exactly one of `booking_id`, `camp_registration_id`, `membership_period_intent_id`.
- **Decision**: copy the camp path for a new subject `kids_enrolment_id`: new columns on `billing_documents`, `billing_operations`, `billing_events`, `notifications_log`; extend the exactly-one checks and the operation kinds (`kids_invoice_issue`); `issueInvoiceForKidsEnrolment` + `kids-mapper.ts`; a `kids_enrolment_id` branch in `reconciliation-service.ts` that activates the enrolment once (`activate_kids_enrolment`), and a retry branch for pending `kids_invoice_issue` operations. Invoice email reuses `mailer.ts` (`sendTransactionalEmail`, From `no-reply@agcpadelacademy.com`).
- **Rationale**: one proven path, legal entity and Bexio settings already right; 012's booking hook stays untouched.

## R4. Where prices are computed

- **Decision**: one Postgres function `kids_quote(...)` is the only pricing engine (FR-005–FR-009, FR-012). It returns, per child: sessions, rate, base, first-class deduction, sibling percentage and amount, total, Club and Academy shares. The purchase RPC stores its result on the enrolment (snapshot, FR-004); the assignment step calls it again with the real weekdays to fix the final amount. The screens only display what it returns.
- **Rationale**: issue #25 forbids a second pricing engine in the UI; `numeric` arithmetic in SQL is exact to the cent; `tests/sql` can assert the examples (17 × 22.50 = 382.50, autumn 2026 = 17 sessions).
- **Rules encoded** (from the spec):
  - chargeable sessions = dates of the child's weekdays with `date ≥ start_week` and `≤ semester end`, minus closure dates;
  - estimate before assignment = sum of the N largest weekday counts from the start week (so final ≤ estimate);
  - first free class = one session's price off, only if the child has no earlier non-cancelled Kids enrolment;
  - sibling percentage for the children of one purchase = `pct(k + m)` where `k` = siblings already live in that semester and `m` = children in this purchase; `pct(1)=0`, `pct(2)=5`, `pct(≥3)=10`; existing enrolments never change. This gives "5 % / 10 % on the total" when bought together and "only the newcomer" when one joins later;
  - discount applied after the first-class deduction, rounded to the cent (half up) per child.

## R5. Calendar

- **Decision**: `kids_semesters` (name, start, end, status `draft/open/closed`) + `kids_semester_closures` (date range, reason type, note). Function `kids_semester_calendar(semester_id)` returns every teaching date per weekday and the list of excluded dates with reasons; `kids_semester_weeks(semester_id)` returns the Mondays of weeks with at least one session. Closures are entered as **ranges** because school holidays are one or two weeks long.
- **Not built** (spec D5): per-group session generation, freeze workflow, coach rosters.

## R6. Registration form and email to the academy

- **Finding**: children already hold name, date of birth, padel level, allergies, emergency contact, avatar (`0014`, `0016`). The Junior Academy form itself is not in the repository.
- **Decision**: Edge Function `kids-submit-registration` (JWT, owner checks like camps) upserts the parent's children, writes one `kids_registrations` row and one `kids_registration_children` row per child (snapshot incl. medical notes, photo/video consent, terms acceptance with timestamp), and emails the academy a summary. Recipient: env `KIDS_REGISTRATION_EMAIL`, falling back to `info@agcpadel.com` (the address already printed on invoices by `generate-invoice-pdf`). Setting the env var is a separate step that needs the person's permission.
- **Open item for the person**: send the Junior Academy form so the field list in `contracts/ui.md` can be matched one by one.

## R7. Purchase

- **Decision**: RPC `kids_purchase(p_registration_id, p_semester_id, p_items jsonb)` (SECURITY DEFINER, `auth.uid()` must own the registration and every child; refused for inactive clients like camps). Inserts one `kids_enrolments` row per child in `waiting_group`, with the quote snapshot. No Bexio call at purchase. RPC `kids_quote_preview(...)` lets the screen show the same numbers before confirming.

## R8. Assignment, invoice, activation

- **Decision**: Edge Function `kids-admin` (admin only) with actions `assign` (set groups/weekdays → final quote → status `waiting_payment` → issue invoice → email the parent days, group and invoice PDF), `reassign` (audited, no price change; any money difference is a manual adjustment), `adjust` (FR-010), `cancel` (only before invoice; after invoice the Admin cancels in Bexio first). Activation happens in `bexio-reconcile` (R3). `ended` is derived from the semester end date in the read views, not written by a job.

## R9. Migrations and order

- Production head is `0028`. This feature adds:
  - `0029_f118_kids_semesters.sql` — semesters, closures, `groups.program`, price rules and settings, registrations, enrolments, enrolment groups, state events, calendar and pricing functions, purchase RPCs, RLS.
  - `0030_f118_kids_billing.sql` — `kids_enrolment_id` on billing tables, checks, operation kind, `activate_kids_enrolment`.
- Each is applied separately with the person's explicit yes, after `supabase migration list`, followed by its `tests/sql` assertions.

## R10. Deadline

- Today 2026-12-07; the person is away 19–27 December; spring 2027 must be on sale early January. Proposed order: Track A user stories by ~16 December (backend + Admin panel usable on the current Admin page), migrations applied with permission before the 19th, Track B (new website on `main`) in parallel, parent screens mounted on `/new` right after Track B. The Admin can create spring 2027 and its Kids groups before the 19th.
