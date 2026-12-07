# Quickstart — 013 Kids semester enrolment

## Automatic checks (on the computer, before the pull request)

- `npm run lint`, `npm test` (pricing display helpers, `src/lib/kids.js` with a mocked Supabase client).
- Deno tests in `supabase/functions/` (`kids-mapper`, `issueInvoiceForKidsEnrolment`, reconciliation branch, `kids-submit-registration`, `kids-admin`).
- After each migration is applied (with permission): `tests/sql/0029_f118_kids_semesters.test.sql`, `tests/sql/0030_f118_kids_billing.test.sql`.

SQL assertions must include:
1. Autumn 2026 (start 2026-08-17, end 2026-12-18, Herbstferien closure) → 17 sessions on every weekday. *(Exact start date and holiday dates to be entered from the Junior form.)*
2. 17 × 22.50 = 382.50 exactly; 17 × 25.00 − 25.00 (first class) = 400.00.
3. Two children bought together → each total −5 %; third child added later → only that child −10 %; earlier rows unchanged.
4. A Monday child loses Easter Monday and Whit Monday; a Wednesday sibling does not.
5. Estimate ≥ final for every weekday combination.
6. A parent cannot quote, buy, read or change another parent's child or enrolment; a second live enrolment of the same child in the same semester is refused.

## Scenarios for the person on the Vercel preview

Use a test parent account and test children; delete test enrolments afterwards from the Admin panel (cancel) and cancel test invoices in Bexio.

| # | Who | Steps | Expected |
|---|---|---|---|
| 1 | Admin | Kids tab → create "Spring 2027", dates, school holidays, public holidays | sessions per weekday shown, excluded dates listed with reason |
| 2 | Admin | Create two Kids groups (60 min Monday, 60 min Wednesday) | groups listed, not visible in adult memberships |
| 3 | Parent | `/new/kids` → Register → two children → Submit | academy inbox receives one email with both children |
| 4 | Parent | Next → both "60 min, 1 day", first week → Confirm | estimate shows first class free and 5 % sibling discount; profile shows both "Waiting for group" |
| 5 | Admin | Assign child 1 to Monday, child 2 to Wednesday | parent gets an email with days and invoice; Monday child's invoice has fewer sessions if a holiday falls on Monday |
| 6 | Admin | Mark one invoice paid in Bexio, wait for the payment check | that enrolment is Active on the profile and in Admin |
| 7 | Parent | Later: register a third child, buy | only the third child gets 10 % off; the first two invoices unchanged |
| 8 | Parent | Profile → "Continues next semester" off | Admin sees "not continuing"; no cancel button for the current semester |
| 9 | Anyone | Current website (`/`) | no Kids purchase anywhere |
