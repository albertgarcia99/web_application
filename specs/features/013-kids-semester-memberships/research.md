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

- **Decision**: one Postgres function `kids_quote(...)` is the only pricing engine (FR-005–FR-009). It returns, per child: sessions, rate, base, sibling percentage and amount, total, Club and Academy shares. The purchase RPC stores its result on the enrolment (snapshot, FR-004); the assignment step calls it again with the real weekdays to fix the final amount. The screens only display what it returns.
- **Rationale**: issue #25 forbids a second pricing engine in the UI; `numeric` arithmetic in SQL is exact to the cent; `tests/sql` can assert the examples (17 × 22.50 = 382.50, autumn 2026 = 17 sessions).
- **Rules encoded** (from the spec):
  - chargeable sessions = dates of the child's weekdays with `date ≥ start_week` and `≤ semester end`, minus closure dates;
  - estimate before assignment = sum of the N largest weekday counts from the start week (so final ≤ estimate);
  - sibling percentage for the children of one purchase = `pct(k + m)` where `k` = siblings already live in that semester and `m` = children in this purchase; `pct(1)=0`, `pct(2)=5`, `pct(≥3)=10`; existing enrolments never change. This gives "5 % / 10 % on the total" when bought together and "only the newcomer" when one joins later;
  - no free-class deduction (spec decision 20: the trial class is arranged outside the website);
  - discount rounded to the cent (half up) per child;
  - allowed products depend on the programme: 90 min and 3 days only for `junior_pre_competition` and `competition_team` (FR-005a), checked in the database, not only in the form.

## R5. Calendar

- **Decision**: `kids_semesters` (name, start, end, status `draft/open/closed`) + `kids_semester_closures` (date range, reason type, note). Function `kids_semester_calendar(semester_id)` returns every teaching date per weekday and the list of excluded dates with reasons; `kids_semester_weeks(semester_id)` returns the Mondays of weeks with at least one session. Closures are entered as **ranges** because school holidays are one or two weeks long.
- **Not built** (spec D5): per-group session generation, freeze workflow, coach rosters.

## R6. Registration form and email to the academy

- **Finding**: children already hold name, date of birth, padel level, allergies, emergency contact, avatar (`0014`, `0016`). The Junior Academy form itself is not in the repository.
- **Decision**: Edge Function `kids-submit-registration` (JWT, owner checks like camps) upserts the parent's children, writes one `kids_registrations` row and one `kids_registration_children` row per child (snapshot incl. medical notes, photo/video consent, terms acceptance with timestamp), and emails the academy a summary. Recipient: env `KIDS_REGISTRATION_EMAIL`, falling back to `info@agcpadel.com` (the address already printed on invoices by `generate-invoice-pdf`). Setting the env var is a separate step that needs the person's permission.
- **Resolved 2026-12-07**: the paper form was shared; fields in R11, PDF in R13, language in R12.

## R7. Purchase

- **Decision**: RPC `kids_purchase(p_registration_id, p_semester_id, p_items jsonb)` (SECURITY DEFINER, `auth.uid()` must own the registration and every child; refused for inactive clients like camps). Inserts one `kids_enrolments` row per child in `waiting_group`, with the quote snapshot. No Bexio call at purchase. RPC `kids_quote_preview(...)` lets the screen show the same numbers before confirming.

## R8. Assignment, invoice, activation

- **Decision**: Edge Function `kids-admin` (admin only) with actions `assign` (set groups/weekdays → final quote → status `waiting_payment` → issue invoice → email the parent days, group and invoice PDF), `reassign` (audited, no price change; any money difference is a manual adjustment), `change_product` (programme, duration, days; recomputes the price only before the invoice, FR-010a), `adjust` (FR-010), `cancel` (only before invoice; after invoice the Admin cancels in Bexio first). Activation happens in `bexio-reconcile` (R3). `ended` is derived from the semester end date in the read views, not written by a job.

## R9. Migrations and order

- Production head is `0028`; feature 014 takes `0029` (groups). This feature adds:
  - `0030_f118_kids_semesters.sql` — semesters, closures, `groups.program`, price rules and settings, registrations, enrolments, enrolment groups, state events, calendar and pricing functions, purchase RPCs, export view, private bucket `kids-registrations`, draft semesters with closures (R17), RLS.
  - `0031_f118_kids_billing.sql` — `kids_enrolment_id` on billing tables, checks, operation kinds (`kids_invoice_issue`, `kids_late_fee_issue`), reminder/fee columns, `activate_kids_enrolment`, daily `pg_cron` job calling `kids-collection-run`.
- Each is applied separately with the person's explicit yes, after `supabase migration list`, followed by its `tests/sql` assertions.

## R10. Deadline

- Today 2026-12-07; the person is away 19–27 December; spring 2027 must be on sale early January. Proposed order: Track A user stories by ~16 December (backend + Admin panel usable on the current Admin page), migrations applied with permission before the 19th, Track B (new website on `main`) in parallel, parent screens mounted on `/new` right after Track B. The Admin can create spring 2027 and its Kids groups before the 19th.

## R11. Registration fields (paper form, 2026-12-07)

- **Finding**: the academy's paper form "Anmeldeformular – ein Kind" (German, August–December 2026) has: guardian (name, relationship father/mother/legal guardian, address, postcode/city, phone, email, billing address if different), emergency contact (name, relationship, phone), child (name, date of birth, age, school, padel experience in 5 options, other sports/remarks, programme in 7 options, training days, time/group, frequency, medical yes/no + details), photo/video yes/no, conditions with 11 boxes, signature with name, place, date.
- **Decision**: same questions on the website (spec FR-028) with these changes from the product owner: training days become optional **preferred days**, no time/group field, duration added, programme limits the products (FR-005a), conditions rewritten (no 48-hour rule), 11 boxes reduced to 3, typed name instead of drawn signature. The filled form the product owner shared contains a real family's data; it was not copied anywhere.

## R12. Language

- **Finding**: `/new` stores the visitor's language in `localStorage` (`agc-new-language`), codes `EN`, `ES`, `DE`, `FR`, `IT` (`newLanguage.jsx`, `newContent.js`).
- **Decision**: the form labels and conditions live in `newContent.js` (five languages, like the rest of `/new`). The browser sends the current code with the registration; it is stored on `kids_registrations.language` and used for the PDF, the parent's emails (registration copy, days assigned, reminder) and the late-fee notice. Edge Function texts live in `_shared/kids/kids-copy.ts` in the same five languages. The academy's copy uses the same PDF.

## R13. Registration PDF and storage

- **Finding**: PDFs are already produced in Edge Functions with `pdf-lib@1.17.1` (`generate-invoice-pdf`); the constitution keeps PDF generation server-side.
- **Decision**: `kids-submit-registration` builds the PDF with `pdf-lib`, stores it in a new **private** Storage bucket `kids-registrations` at `{parent_id}/{registration_id}.pdf` (owner-path-or-admin policies like `child-avatars` in `0016`), and attaches it to both emails. The Admin panel lists all registrations with a download link (signed URL). This is "the folder" the product owner asked for; the email is the second copy.

## R14. Spreadsheet of registered children

- **Decision**: Admin button "Download spreadsheet" in the Kids panel. It calls the read-only view `kids_registration_export` (Admin only) and builds a CSV in the browser: UTF-8 with BOM, semicolon separator, so Swiss Excel opens it with accents and umlauts. One row per child: every form field, registration date, language, semester, product, start week, status, groups/days, sessions, total, invoice number and payment state. Generated on demand, so it always contains every registration so far; nothing to maintain.
- **Alternatives rejected**: a file that grows on each registration (can get out of step, needs storage writes and locking); a Google Sheet (new external service and credentials); `.xlsx` (needs a new library; CSV is enough for now).

## R15. Billing address different from the home address

- **Finding**: Bexio invoices take their address from the Bexio contact; one contact per user is stored today (`billing_contacts`, filled from `profiles`).
- **Decision**: when a registration has a different billing address, `issueInvoiceForKidsEnrolment` creates (once) a second Bexio contact for that address, stores its id on the registration (`billing_contact_external_id`), and uses it for that family's Kids invoices of that registration. The parent's main contact and adult invoices are not touched.

## R16. Reminder and late fee

- **Finding**: adults (F1.26) send one reminder on the 20th and F1.09 creates a 10 % cancel fee invoiced through the same path; jobs run with `pg_cron` + `net.http_post` (`0025`).
- **Decision**: new scheduled Edge Function `kids-collection-run`, daily at 08:00 Europe/Zurich: (1) semester invoices issued ≥ 20 days ago, not fully paid, no reminder yet → one reminder email (parent's language) and `reminder_sent_at`; (2) issued ≥ 30 days ago, not fully paid, no fee yet → one late-fee invoice of 10 % (configuration `late_fee_pct`) through the Bexio path with idempotency key `kids-enrolment:<id>:late-fee:v1`, `late_fee_document_id` set. Nothing else is ever sent. Missed runs catch up once.
- **Confirmed by the product owner (2026-12-07)**: the fee is 10 % of the semester invoice, one month after the invoice.

## R17. Calendar data

- **Finding**: official sources read on 2026-12-07: Schule Villmergen "Ferienplan" (version 03.08.2026, school years 2026/27–2029/30, plus the yearly school-free days) and the Aargau "Merkblatt Gesetzliche Feiertage" (Bezirk Bremgarten: New Year, Good Friday, Ascension, Corpus Christi, 1 August, Assumption, All Saints, Christmas, St Stephen; no Easter Monday, no Whit Monday). The school list is wider and is the one that rules (spec D9).
- **Decision**: `0030` inserts **draft** semesters Spring 2027 and Autumn 2027 with their closures from the spec's *Calendar data*, and Autumn 2026 as `closed` (for the 17-session check). The Admin reviews and opens them; nothing is hard-coded in functions.
