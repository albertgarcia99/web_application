# UI contracts — 013 Kids semester enrolment

Texts in English first (spec assumption); the `/new` five-language texts are added for the visible labels that `newContent.js` already covers. No purchase on the current website (FR-018).

## Parent — new website (`/new`, needs Track B)

### Kids page `/new/kids`
- Existing semester / prices / missed-sessions sections stay. Add the sibling discount line (5 % with two children, 10 % with three or more; a sibling who joins later gets it on their own price).
- Button **Register** → `/new/kids/register` (sign in first, then come back).

### `/new/kids/register` — two steps, one page
**Step 1 — Registration form** (component `KidsRegistrationForm`)
- Parent/guardian: name and email (read-only from profile), phone, address — pre-filled.
- Emergency contact: name, phone (country prefix first, as in `ChildForm`).
- Children, 1 to 3 ("Add another child"): pick an existing child (pre-filled) or a new one; first name, last name, date of birth (DD.MM.YYYY), padel experience, training notes (helper text: "The academy chooses days and group"), allergies / medical / important information, photo/video consent (Yes / No, no default), and one terms checkbox for the whole form.
- **Submit** → shows "Registration sent to the academy", then **Next**.
- Field list to be matched against the Junior Academy form (research R6).

**Step 2 — Choose the semester package** (component `KidsPurchaseStep`)
- Semester picker (open semesters only).
- Per child: duration (60 / 90 min), days a week (1 / 2 / 3), start week (list of counting weeks with dates; first = next week not started).
- Summary from `kids_quote_preview`: sessions (estimate), price per session, first class free, sibling discount, total per child, total of the purchase, and the note "Exact amount on the invoice, after the academy assigns the days; public holidays on those days are deducted."
- Rules box: fixed days chosen by the academy; missed sessions are not made up (except doctor's certificate, same semester); no refund and no cancellation once bought.
- **Confirm** → `kids_purchase` → "Done. We will send you the days and the invoice."
- Leaving after step 1: the profile shows "Registration sent — choose package" for those children.

### Profile `/new/profile` and `/new/children`
- Section **Kids Academy** (component `KidsEnrolmentsSection`): one card per child: semester, product, start week, status (`Waiting for group`, `Waiting for payment`, `Active`, `Ended`, `Cancelled`), group and weekdays/times once assigned, sessions, total, invoice link (existing invoice dialog).
- Switch "Continues next semester" (US5) with the explanation that the current semester cannot be cancelled.
- Button "Enrol for <next semester>" for children that continue, going to step 2 directly.
- Shown on the same profile as the adult membership section (FR-025).

## Admin — existing Admin dashboard, new tab **Kids** (`KidsAdminPanel`, reused by `/new/admin`)

1. **Semesters**: list; create/edit name and dates; closures as date ranges with reason; live preview of sessions per weekday and excluded dates; status Draft / Open / Closed.
2. **Kids groups**: list/create/edit (name, weekday, time from–to, capacity, active).
3. **Enrolments**: filter by semester and status; columns child, parent, product, start week, estimate/total, status, invoice; actions Assign (pick N groups of the right duration on different weekdays, see final price before confirming), Reassign (reason), Adjust (reason), Cancel (reason), Retry invoice; "Not continuing" flag visible.
4. **Registrations**: list with link to details (incl. medical notes), "email not sent" flag.
