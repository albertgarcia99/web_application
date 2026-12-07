# UI contracts — 013 Kids semester enrolment

All parent-facing texts in the five `/new` languages (EN, ES, DE, FR, IT), chosen automatically from the language the parent is reading the website in (`useNewLanguage`). No purchase on the current website (FR-018).

## Parent — new website (`/new`, needs Track B)

### Kids page `/new/kids`
- Existing semester / prices / missed-sessions sections stay; the missed-sessions text says: no 48-hour rule, make-up only with a doctor's certificate, same semester.
- Add the sibling discount line (5 % with two children bought together, 10 % with three or more; a sibling who joins later gets it on their own price).
- "First class free" becomes: "New to the academy? The first trial class is free — contact us (contact page or WhatsApp) to arrange it."
- Button **Register** → `/new/kids/register` (sign in first, then come back).

### `/new/kids/register` — two steps
**Step 1 — Registration form** (`KidsRegistrationForm`)

1. *Parent or legal guardian*: full name, relationship (father / mother / legal guardian), address, postcode and city, phone, email (pre-filled from profile), billing address if different (optional).
2. *Emergency contact*: full name, relationship to the child, phone (country prefix first, as in `ChildForm`).
3. *Child* (repeated by **Add a sibling**, up to 3; a saved child can be picked and is pre-filled):
   - full name, date of birth (DD.MM.YYYY), age (shown, computed), school attended;
   - padel experience (none · under one year · one to two years · over two years · plays or played competitions), other sports or remarks;
   - training programme (Baby Padel 3–5 · Mini Padel 5–7 · Padel School 7–9 · Junior Development 10–12 · Junior Pre-Competition 13–16 · Competition Team 10–16 · level assessment needed); soft warning if the age does not match;
   - preferred days Monday–Friday (optional; helper text "The academy decides days and time");
   - duration (60 / 90 min) and days a week (1 / 2 / 3) — 90 min and 3 days only shown for Pre-Competition and Competition Team;
   - medical or important information: No / Yes + details (required choice);
   - photo/video: Yes / No (required, no default).
4. *Conditions* (full text visible; versioned per semester): whole-semester commitment, no refund, no cancellation once bought, no 48-hour rule, make-up only with a doctor's certificate in the same semester, group placement by the academy, use of data. Three required boxes: "The information is correct and I am authorised to register the child(ren)", "I accept the registration, payment and attendance conditions", "I have stated the photo/video choice for each child".
5. *Signature*: full name and place (typed). Date shown, recorded by the server.
- **Submit** → "Registration sent. A copy (PDF) is on its way to your email." with a link to the PDF, then **Next**.

**Step 2 — Semester and start week** (`KidsPurchaseStep`)
- Semester picker (open semesters only).
- Per child (product from step 1, read-only): start week list with dates (first = next week not started).
- Summary from `kids_quote_preview`: estimated sessions, price per session, sibling discount, total per child and for the purchase; note "Exact amount on the invoice once the academy assigns the days; school-free days on those days are not charged."
- Rules box (same as conditions, short).
- **Confirm** → `kids_purchase` → "Done. We will send you the days, times and the invoice."
- Leaving after step 1: the profile shows "Registered — choose start week".

### Profile `/new/profile` and `/new/children` (`KidsEnrolmentsSection`)
- One card per child: semester, programme, product, start week, status (Waiting for group / Waiting for payment / Active / Ended / Cancelled), group(s) with weekday and time once assigned, sessions, total, invoice link, registration PDF link, "reminder sent" / "late fee" notes when they exist.
- Switch "Continues next semester" with the explanation that the current semester cannot be cancelled.
- Button "Enrol for <next semester>" (goes to step 2; asks to confirm the form answers are still correct).
- On the same profile as the adult membership section.

## Admin — existing Admin dashboard, new tab **Kids** (`KidsAdminPanel`, reused by `/new/admin`)

1. **Semesters**: list; create/edit name and dates; closures as date ranges with reason; live preview of sessions per weekday and excluded dates; Draft / Open / Closed. Seeded drafts for spring and autumn 2027 to review and open.
2. **Kids groups**: list/create/edit (name, weekday, time from–to, capacity, active).
3. **Enrolments**: filter by semester and status; columns child, age, programme, experience, preferred days, product, start week, estimate/total, status, invoice, reminder, late fee, "not continuing"; actions Assign (N groups of the right duration on different weekdays; final price shown before confirming), Change product, Reassign, Adjust, Cancel, Retry invoice. Medical information shown in the detail view only.
4. **Registrations**: list with date, parent, children, language, email status; **Download PDF** per registration; **Download spreadsheet** (semester or year) → CSV for Excel with one row per child.
