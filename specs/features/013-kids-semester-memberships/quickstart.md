# Quickstart — 013 Kids semester enrolment

## Automatic checks (on the computer, before the pull request)

- `npm run lint`, `npm test` (`src/lib/kids.js`, form validation incl. programme → allowed products, CSV export builder with accents and semicolons).
- Deno tests in `supabase/functions/`: `kids-mapper` (lines, language, billing contact), `issueInvoiceForKidsEnrolment`, `issueKidsLateFee`, reconciliation branch, `kids-submit-registration` (ownership, validation, PDF built, email failure keeps the registration), `kids-admin`, `kids-collection-run` (day 19 nothing, day 20 one reminder, day 30 one fee, re-runs send nothing more, paid invoice gets nothing).
- After each migration is applied (with permission): `tests/sql/0030_f118_kids_semesters.test.sql`, `tests/sql/0031_f118_kids_billing.test.sql`.

SQL assertions must include:
1. Autumn 2026 seed → 17 sessions Mon–Fri. Spring 2027 seed → 20 / 22 / 22 / 20 / 19. Autumn 2027 seed → 17 / 18 / 18 / 18 / 17.
2. 17 × 22.50 = 382.50 exactly; no free-class deduction anywhere.
3. Two children bought together → each −5 %; a third bought later → only that child −10 %; earlier rows unchanged.
4. Spring 2027: a Monday child from the first week = 20 sessions; a Wednesday child = 22.
5. Estimate ≥ final for every weekday combination.
6. `padel_school` with 90 min or 3 days is refused; `competition_team` with 90 min and 3 days is accepted.
7. A parent cannot quote, buy, read or change another family's child, enrolment, registration or PDF; a second live enrolment of a child in a semester is refused; the export view is Admin only.

## Scenarios for the person on the Vercel preview

Use a test parent account and test children; afterwards cancel test enrolments in the Admin panel and cancel test invoices in Bexio.

| # | Who | Steps | Expected |
|---|---|---|---|
| 1 | Admin | Kids tab → open the seeded "Spring 2027" | 20 / 22 / 22 / 20 / 19 sessions Mon–Fri; holidays and school-free days listed |
| 2 | Admin | Groups tab (feature 014) → check or create Kids groups (60 min Monday, 90 min Wednesday) | listed under Kids; not offered in adult memberships |
| 3 | Parent | Website in German → `/new/kids` → Register → one child Padel School + "Add a sibling" Competition Team → submit | Padel School cannot pick 90 min; German PDF arrives to the academy inbox and the parent |
| 4 | Parent | Next → Spring 2027, first week → confirm | 5 % sibling discount shown; profile shows both "Waiting for group" |
| 5 | Admin | Registrations → Download spreadsheet | opens in Excel, both children, umlauts correct; PDF downloadable |
| 6 | Admin | Assign Monday group to child 1, Wednesday group to child 2 | parent receives days, times and invoices; child 1 has 20 sessions, child 2 has 22 |
| 7 | Parent | Repeat 3 in Italian with a different billing address | Italian form and PDF; invoice addressed to the billing address |
| 8 | Admin | Mark one invoice paid in Bexio, wait for the payment check | Active on profile and in Admin; the parent can open both invoices from the profile |
| 9 | — | Leave the other invoice unpaid (or test with a shortened setting on the test project) | day 20 one reminder; day 30 one late-fee invoice; nothing after |
| 10 | Parent | Profile → "Continues next semester" off | Admin sees it; no cancel button for the current semester |
| 11 | Anyone | Current website (`/`) | no Kids purchase anywhere |

## Before the preview works

- Needs feature 014 (`0029_f108_group_management`) applied first, then `0030`, then `0031`, each with its own yes.
- Edge Functions to deploy (each with its own yes): `kids-submit-registration`, `kids-admin`, `kids-collection-run` (verify_jwt off), and redeploy `bexio-reconcile` and `billing-invoice-document` after `0031`.
