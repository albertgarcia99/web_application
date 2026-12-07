# Feature Specification: Kids semester enrolment bought from the new website

**Feature Branch**: `sdd/013-kids-semester-memberships`

**Created**: 2026-12-06 · **Updated**: 2026-12-07 (registration form, payment reminders, calendar)

**Status**: Draft

**Input**: User description: "Que los padres puedan comprar el abono semestral de niños desde la web nueva (`/new`, sección Kids), no en la web actual. Listo para enero de 2027. Seis productos: 60 o 90 minutos × 1, 2 o 3 días por semana." Plus the product owner's decisions of 2026-12-06 and 2026-12-07 (see *Context and decisions*).

> **Forward spec (delta).** Source issues in `AGCPadelAcademy/web_application`: #23 F1.18 Kids Semesters (owner of the child's semester enrolment and "Register Child"), #24 F1.19 Kids Academic Calendar, #25 F1.20 Kids Pricing Engine, #26 F1.21 Kids Cancellations & Recoveries. This feature delivers the **smallest slice of F1.18 + F1.19 + F1.20** that lets a parent register children and buy a semester, paid by invoice. It does not build the full F1.19 session engine or F1.21 cancellation/recovery booking.
>
> Living specs reused as-is: children and the parent's Children area come from [`010-padel-camps`](../010-padel-camps/spec.md) (F1.25, parent-owned children, migrations `0014`/`0016`); invoicing and Bexio payment confirmation from [`007-bexio-integration`](../007-bexio-integration/spec.md) (F1.03); Groups from [`011-adult-memberships`](../011-adult-memberships/spec.md) (F1.09); the adult reminder and fee pattern from [`011-membership-automatic-collection`](../011-membership-automatic-collection/spec.md) (F1.26). The adult "purchase → automatic membership" of `012-membership-auto-enrollment` (merged, migration `0028`) is a reference pattern only.

## Context and decisions

### What exists on 2026-12-07 (confirmed from source)

- `main` has a **children** model owned by the parent (first/last name, date of birth, padel level, allergies, emergency contact, avatar, archived flag) and the pages `/children` and `/children/:childId`. Children are used today only for camp registrations.
- `main` has **no** Kids semester, Kids enrolment, academic calendar, school-holiday list, Kids pricing or Kids registration form.
- `main` has **Groups** (F1.09, migration `0024`): one weekday, start and end time, capacity. There is no screen to create groups.
- The **new website** (`/new`, five languages chosen by the visitor) is **not on `main`**; it lives on branch `sdd/new-frontend-content`, cut before F1.09/F1.26/012.
- The academy's paper form "Anmeldeformular – ein Kind, Junior Academy August–Dezember 2026" (German PDF, shared by the product owner on 2026-12-07) is the source of the registration fields. Its conditions still describe the 48-hour rule and a three-week make-up window, which the product owner replaced (decision 6).

### Product owner decisions — round 1 (2026-12-06)

1. Kids pay **once per semester**, never monthly. Semesters: **January–July** (spring) and **August–December** (autumn). In summer there are only camps. **School holidays and school-free days are never charged.**
2. Price **per session** (issue #25): 60 min → CHF 25.00 / 22.50 / 20.00 with 1 / 2 / 3 days a week; 90 min → CHF 37.50 / 35.00 / 32.50. The semester total comes from the **real number of sessions** (autumn 2026 = 17 per weekly day, ending 18-12-2026).
3. **Joining mid-semester**: the parent chooses **from which week** the child starts; the sessions before that week are not charged.
4. Parents **do not choose day, time or group**. The academy assigns them; they stay fixed for the semester.
5. Parents manage their children from their own profile; a parent who is also an adult student uses the same profile.
6. Missed sessions are **not made up**, except exceptional cases with a doctor's certificate. There is **no 48-hour rule** for Kids (supersedes issue #26 and the paper form on this point).
7. ~~First Kids class free as a price deduction~~ — replaced by decision 20.
8. Payment by **bank transfer / Bexio invoice**, no Stripe, no card.
9. **Registration form first, then purchase, in one flow.**
10. **Sibling discount**: children bought together → 5 % (two) or 10 % (three or more) on their total, whatever the product. A sibling who joins later gets the discount **only on their own price**; what was already bought never changes.
11. **No cancellation of a bought semester** by the parent. "Not continuing" applies to the next semester.

### Product owner decisions — round 2 (2026-12-07)

12. The website form uses **the same questions as the paper form**, for one child, with **"Add a sibling"** for more children in the same submission (the sibling form is the same form).
13. Parents may mark **preferred days** (optional, informative). The academy decides days and time.
14. Parents choose the **training programme** (Baby Padel 3–5, Mini Padel 5–7, Padel School 7–9, Junior Development 10–12, Junior Pre-Competition 13–16, Competition Team 10–16, "level assessment needed"). The Admin sees it to place children in groups.
15. **90 minutes and 3 days a week only for Junior Pre-Competition and Competition Team.** All other programmes: 60 minutes, 1 or 2 days a week.
16. The **Admin can change programme and duration** after registration; any price difference is handled by the Admin.
17. The form, its emails and its PDF are in **the language the parent is using on the website** (automatic).
18. A **PDF copy** of each registration goes to the academy and to the parent, and the academy keeps all of them in one place.
19. The academy can download **at any time a spreadsheet (Excel-compatible) of all registered children**, which always includes everyone registered so far.
20. **Free trial class**: only for children new to the academy, arranged **directly with the academy** (contact button, WhatsApp), outside the website purchase. Children enrolled in the academy pay from the first session. **No free-class deduction** in the semester price.
21. If the parent gives a **different billing address**, the Bexio invoice goes **to that address**.
22. **Payment follow-up like adults**: one invoice per semester; an automatic **reminder after 20 days** if unpaid; an automatic **late fee after one month** if still unpaid. No other invoices are sent.
23. **Calendar** from the official holiday plan of Schule Villmergen and the Aargau public holidays (see *Calendar data*).

### Discrepancies found (documentation vs. code vs. decisions)

| # | Source A | Source B | Status |
|---|---|---|---|
| D1 | Issue #26 and the paper form: cancel ≥ 48 h → make-up within 3 weeks | Decision 6 | **Resolved**: no 48-hour rule for Kids; the website conditions text says so. |
| D2 | Issue #25 + paper sibling form: 5 % / 10 % per child by position | Decision 10 | **Resolved** as decision 10. |
| D3 | Price from real sessions; days assigned later | Holidays on specific weekdays | **Resolved**: deducted only if on the child's day; final price fixed at assignment. |
| D4 | Buy on `/new` | `/new` not on `main` | Dependency (plan, Track B). |
| D5 | Issue #24 full calendar engine | January deadline | Only semester dates + dates without training. |
| D6 | Decision 5 "un-enrol" | Decision 11 | **Resolved**: "not continuing next semester". |
| D7 | Paper form: parents tick training days and time | Decision 4 + 13 | **Resolved**: only optional preferred days. |
| D8 | Previous draft: first class free as a deduction | Decision 20 | **Resolved**: no deduction; trial arranged outside the website. The `/new` Kids text "first class is free" must say "for new children, contact us". |
| D9 | Aargau public holidays for Bezirk Bremgarten do **not** include Easter Monday and Whit Monday | Schule Villmergen school-free days **do** include them (plus Schmutziger Donnerstag, Friday after Ascension, Friday after Corpus Christi) | **Resolved**: the school plan rules (decision 1: "school-free days are never charged"). |

## Clarifications

### Session 2026-12-06

- Q1 (D1): 48-hour rule for Kids? → "No existe la regla de 48 horas para niños." Only a doctor's certificate, same semester (FR-027).
- Q2 (D3): When is the price final? → "Si cae en festivo se tiene que descontar del precio, si viene en ese día." Estimate at purchase, exact invoice at assignment (FR-006, FR-021).
- Q3 (D2): Sibling discount? → Yes, on the total of the children together (FR-009).
- Follow-up: sibling joining later → "solo al hermano que ha entrado más tarde" (FR-009).
- Follow-up: un-enrolling a sibling → "un hermano no se puede dar de baja" (FR-026).
- Follow-up: registration form, then "Next" to buy (User Story 1).

### Session 2026-12-07

- Paper form → same questions on the website; "Add a sibling" (FR-028).
- Days/time → academy decides; optional preferred days (FR-028).
- Programme → kept; 90 min and 3 days only for Pre-Competition and Competition Team (FR-005a).
- Admin changes programme/duration → allowed (FR-010a).
- Language → automatic from the website language (FR-032).
- PDF copy → yes, to the academy and the parent (FR-029, FR-033).
- Spreadsheet of registered children → always up to date, downloadable (FR-034).
- Free trial → new children only, arranged directly with the academy; no price deduction (FR-012).
- Billing address → invoice to that address (FR-021a).
- Payment follow-up → reminder after 20 days, late fee after one month, nothing else (FR-035–FR-037).
- Calendar → take it from Schule Villmergen and Aargau (*Calendar data*).

## Calendar data (from official sources, 2026-12-07)

Source: "Ferienplan der Schule Villmergen" (schule-villmergen.ch, version dated 03.08.2026) and "Merkblatt Gesetzliche Feiertage im Kanton Aargau" (ag.ch, column Bezirk Bremgarten). These are **data** that the Admin enters or confirms in the Admin panel (FR-002); they are not written into application logic.

**School-free days every year (Schule Villmergen)**: Schmutziger Donnerstag, Good Friday, Easter Monday, Ascension and the Friday after, Whit Monday, Corpus Christi and the Friday after, Assumption (15 Aug), All Saints (1 Nov).

| Semester | First week | Last school day | Holidays (no training) | Single school-free days on weekdays | Sessions per weekday Mon / Tue / Wed / Thu / Fri |
|---|---|---|---|---|---|
| Autumn 2026 | Mon 10.08.2026 | Fri 18.12.2026 | Herbst 26.09–11.10.2026 | (15.08 Sat, 01.11 Sun) | 17 / 17 / 17 / 17 / 17 (matches the paper form) |
| Spring 2027 | Mon 04.01.2027 | Fri 02.07.2027 | Sport 30.01–14.02.2027; Frühling 10.04–25.04.2027 | Good Friday 26.03, Easter Monday 29.03, Ascension 06.05 + Fri 07.05, Whit Monday 17.05, Corpus Christi 27.05 + Fri 28.05 (Schmutziger Donnerstag 04.02 falls in the Sport holidays) | 20 / 22 / 22 / 20 / 19 |
| Autumn 2027 | Mon 09.08.2027 | Thu 23.12.2027 | Herbst 02.10–17.10.2027 | All Saints Mon 01.11 (15.08 Sun) | 17 / 18 / 18 / 18 / 17 |
| Spring 2028 | Mon 10.01.2028 | Fri 07.07.2028 | Sport 29.01–13.02.2028; Frühling 08.04–23.04.2028 | to be computed by the system from the same rules | — |

Later school years (2028/29, 2029/30) are in the same official plan and can be entered when needed.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A parent registers and buys the semester in one flow (Priority: P1)

A signed-in parent opens Kids on the new website and presses "Register". **Step 1 – registration form**, in the language the parent is reading the website in: parent or legal guardian details (pre-filled from the profile), relationship to the child, billing address if different, emergency contact, and for each child the same questions as the paper form (identity, school, padel experience, other sports, programme, preferred days, duration, days a week, medical information, photo/video consent). "Add a sibling" repeats the child part, up to three children. The parent reads the conditions, ticks three boxes and types their full name and place as signature; date and time are recorded automatically. On submit, the academy and the parent receive the registration as a PDF, and the children are saved on the parent's profile. **Step 2 – "Next"**: the parent chooses the semester and the week each child starts, sees the estimated sessions, the sibling discount and the estimated total, and confirms. The enrolments are "waiting for group". The invoice comes when the academy assigns the days (User Story 3).

**Why this priority**: in January 2027 the new website must take Kids registrations and enrolments.

**Independent Test**: As a parent reading the website in German, register two children in one form (one Padel School 60 min 1 day, one Competition Team 90 min 2 days), submit, press "Next", choose spring 2027 from the first week, confirm. The academy and the parent each receive a German PDF with both children; both enrolments appear on the profile and in the Admin list; the estimated total is 5 % below the sum of both full prices; the Admin spreadsheet now contains both children.

**Acceptance Scenarios**:

1. **Given** a parent who submits the form, **When** it succeeds, **Then** the academy receives one email with the registration PDF (parent and every child), the parent receives a copy, and the flow continues to step 2.
2. **Given** a parent reading the website in Italian, **When** they open and submit the form, **Then** the form, the parent's email and the PDF are in Italian.
3. **Given** the programme Padel School, **When** the parent picks duration and days, **Then** only 60 minutes and 1 or 2 days a week can be chosen; for Junior Pre-Competition or Competition Team, 60 or 90 minutes and 1, 2 or 3 days are allowed.
4. **Given** a submitted registration, **When** the parent leaves before step 2, **Then** everything stays saved and the parent can buy later from the profile without filling in the form again.
5. **Given** a child already known (earlier semester or a camp), **When** the parent registers again, **Then** the saved details are pre-filled and can be updated.
6. **Given** a required field is missing (for example emergency contact, photo/video choice, a condition box or the typed name), **When** the parent submits, **Then** the form says what is missing and nothing is sent.
7. **Given** an open semester, **When** the parent chooses a later start week, **Then** the weeks before it are not counted and the estimate drops; holiday weeks never count.
8. **Given** a parent not signed in, **When** they press "Register", **Then** they sign in or create an account and come back to the form.
9. **Given** a child with a live enrolment in the same semester, **When** the parent tries to buy again for that child, **Then** it is refused with a clear message.
10. **Given** a parent tries to use another parent's child (for example by changing an identifier), **Then** the server refuses it.

---

### User Story 2 - The academy assigns group and days (Priority: P1)

In the Admin panel, the Admin sees the new Kids enrolments with each child's age, programme, experience, preferred days, duration and days a week, and assigns the right number of Kids groups (one per weekday) of the right duration. The Admin can also change the programme or duration. The parent is told the days and times.

**Why this priority**: parents do not choose days, so without assignment no child can train.

**Independent Test**: As Admin, open a "waiting for group" enrolment "90 min, 2 days" with preferred days Tuesday and Thursday; assign a 90-minute Tuesday group and a 90-minute Thursday group. The parent's profile shows the groups, days and times.

**Acceptance Scenarios**:

1. **Given** "90 min, 2 days", **When** the Admin assigns groups, **Then** only 90-minute Kids groups can be chosen, on exactly two different weekdays.
2. **Given** an assigned enrolment, **When** the parent opens the profile, **Then** they see groups, weekdays, times and start week, and cannot change them.
3. **Given** an assigned enrolment, **When** the Admin changes groups, programme or duration, **Then** the change is recorded with who, when and why; an invoice already issued is not changed automatically.
4. **Given** the Admin changes duration or days before assigning, **Then** the price is recomputed with the new product before the invoice is issued.

---

### User Story 3 - One invoice, reminder and late fee (Priority: P1)

When the days are assigned, the parent receives **one invoice for the semester** for that child through Bexio (legal entity CAG Padel Academy GmbH), sent to the billing address the parent gave. If it is still unpaid **20 days** later, the parent receives one reminder. If it is still unpaid **one month** after the invoice, a late fee is invoiced once. When the semester invoice is fully paid, the enrolment becomes **active** without Admin action.

**Why this priority**: this is the money part of the January 2027 goal.

**Independent Test**: Assign days → invoice issued. Leave it unpaid: on day 20 one reminder, on day 30 one fee invoice, nothing more after that. Mark the semester invoice paid in Bexio: after the next payment check the enrolment is active.

**Acceptance Scenarios**:

1. **Given** an enrolment just assigned, **When** the invoice is issued, **Then** it shows child, semester, the sessions on the child's days (dates without training removed), price per session, sibling discount if any, and the total.
2. **Given** two children bought together, **When** both are invoiced, **Then** together they are 5 % below their full prices (10 % with three).
3. **Given** one child already enrolled, **When** a second child is bought later in the same semester, **Then** only the second child gets 5 % (10 % if third); the first invoice is unchanged.
4. **Given** a child on Monday and another on Wednesday in spring 2027, **When** invoiced from the first week, **Then** Monday counts 20 sessions and Wednesday 22.
5. **Given** a parent who gave a different billing address, **When** the invoice is issued, **Then** it is addressed to that billing address.
6. **Given** an invoice still not fully paid 20 days after it was issued, **When** the daily job runs, **Then** the parent receives exactly one reminder that states the amount and that a late fee will be added if it is still unpaid one month after the invoice date.
7. **Given** an invoice still not fully paid one month after it was issued, **When** the daily job runs, **Then** exactly one late-fee invoice is issued for that enrolment; no further reminders or fees follow.
8. **Given** the semester invoice is fully paid, **When** the payment check runs, **Then** the enrolment becomes active once, audited with the system as actor. Partial, cancelled or credited invoices never activate it.
9. **Given** an invoice paid before day 20, **Then** no reminder and no fee.

---

### User Story 4 - The parent sees their children on one profile (Priority: P2)

On the new website profile, the parent sees each child with the enrolment of the current and next semester: status, programme, product, start week, groups and days once assigned, sessions, amount, invoice status, and the registration PDF. A parent who is also an adult student sees their own membership on the same profile.

**Why this priority**: decision 5.

**Independent Test**: A parent with an adult membership and two children, one enrolled and one only registered, sees all three on the same profile with the right status.

**Acceptance Scenarios**:

1. **Given** a parent with two children, **When** they open the profile, **Then** they see both and each status.
2. **Given** a parent who is also an adult member, **Then** the adult membership and the children's enrolments are on the same page.
3. **Given** another parent, **Then** they never see these children, enrolments or PDFs.

---

### User Story 5 - Not continuing next semester (Priority: P2)

From the profile, the parent can say a child will not continue next semester. The current semester is never cancelled by the parent.

**Why this priority**: decisions 5 and 11.

**Independent Test**: Mark "will not continue": the current enrolment and invoice stay; the child is not proposed for the next semester; the Admin sees it.

**Acceptance Scenarios**:

1. **Given** a bought semester, **Then** there is no way for the parent to cancel it; the profile explains why.
2. **Given** "will not continue", **Then** the child is not proposed for the next semester and the Admin is told; the parent can undo it before the next semester opens.
3. **Given** an enrolment the academy cannot place, **When** the Admin cancels it before any invoice, **Then** nothing is owed, the parent is told, and it is audited.

---

### User Story 6 - The Admin prepares a semester (Priority: P1)

The Admin creates a semester with its dates and the dates without training (school holidays, school-free days, academy closures). The system shows the sessions per weekday and the counting weeks. The Admin opens it for sale. Spring 2027 and autumn 2027 can be prepared from the *Calendar data* above.

**Why this priority**: prices come from the real sessions; spring 2027 must be ready before 19 December 2026.

**Independent Test**: Enter autumn 2026 as in *Calendar data*: 17 sessions on every weekday. Enter spring 2027: 20 / 22 / 22 / 20 / 19.

**Acceptance Scenarios**:

1. **Given** dates and closures, **When** the Admin saves, **Then** sessions per weekday and excluded dates with reasons are shown.
2. **Given** overlapping closures, **Then** a date is excluded once.
3. **Given** an open semester with invoiced enrolments, **When** the Admin edits dates or closures, **Then** issued invoices do not change and the change is recorded.
4. **Given** a non-Admin, **Then** they cannot create or change semesters.

---

### User Story 7 - The academy keeps all registrations together (Priority: P2)

The Admin opens the Kids registrations, downloads any registration PDF, and downloads a spreadsheet of all registered children (for a semester or for the year) that already contains everyone registered up to that moment.

**Why this priority**: decisions 18 and 19; the academy works from this list.

**Independent Test**: After three registrations, download the spreadsheet: it opens in Excel with one row per child and every field of the form, plus enrolment status, groups and amount. A fourth registration appears in the next download without any manual step.

**Acceptance Scenarios**:

1. **Given** registrations exist, **When** the Admin downloads the spreadsheet, **Then** it opens in Excel with correct accents and umlauts, one row per child.
2. **Given** a new registration, **When** the Admin downloads again, **Then** the new child is included.
3. **Given** any registration, **When** the Admin opens it, **Then** the same PDF that was emailed can be downloaded.
4. **Given** a non-Admin, **Then** they cannot download the spreadsheet or other families' PDFs.

---

### Edge Cases

- Purchase after the last week has started: that semester is no longer offered.
- A school-free day on the child's day is deducted only if it falls on that day; the estimate can be higher than the final invoice, never lower.
- Siblings bought together but assigned on different days: each already carries the percentage decided at purchase.
- The registration email or PDF fails: the registration is saved, the Admin sees "not sent", and sending is retried.
- Age does not match the chosen programme: the form shows a warning but allows it ("level assessment needed" or Admin decision).
- The Admin changes duration or days after the invoice: the invoice is not changed automatically; the Admin handles the difference (FR-010).
- No group fits: the enrolment stays "waiting for group"; no invoice is issued.
- Deleting a child with an enrolment is refused, as with camps.
- The invoice cannot be created in Bexio: the enrolment stays waiting; the job retries; the Admin sees the error.
- The reminder or fee job misses a day: it runs at the next opportunity, still once per invoice.
- The parent pays after the fee was issued: the semester invoice activates the enrolment; the fee invoice stays owed.
- Amounts with cents (17 × 22.50 = 382.50) are exact, never rounded to francs.

## Requirements *(mandatory)*

### Functional Requirements

**Semester and calendar**

- **FR-001**: Admins MUST create Kids semesters with name, start date, end date and status (draft, open, closed). Only Admins can change them.
- **FR-002**: Admins MUST record dates without training as date ranges with a reason (school holiday, school-free day, public holiday, academy closure, other). Holiday dates MUST NOT be hard-coded in application logic.
- **FR-003**: The system MUST compute per weekday the real sessions of the semester and the weeks that contain at least one session; weeks with no session never count.
- **FR-004**: The sessions and prices an invoice is based on MUST be kept with the enrolment; later semester changes never change an issued invoice.

**Products and pricing**

- **FR-005**: Six products per open semester: 60/90 min × 1/2/3 days a week at the prices of decision 2; prices are configuration and are kept on each enrolment.
- **FR-005a**: 90 minutes and 3 days a week MUST only be available for the programmes Junior Pre-Competition and Competition Team; all other programmes allow 60 minutes and 1 or 2 days a week.
- **FR-006**: Semester amount = price per session × sessions on the child's **assigned weekdays** from the start week to the semester end, minus dates without training on those weekdays. Before assignment the system shows an estimate that is never lower than the final price.
- **FR-007**: The Club share (CHF 5.00 per session at 60 min, CHF 7.50 at 90 min) and the Academy share are kept per enrolment, not shown to parents.
- **FR-008**: Amounts are exact to the cent and stored as money values.
- **FR-009**: Sibling discount: children of one parent bought together for a semester get 5 % (two) or 10 % (three or more) each; a child bought later gets only their own percentage by position (5 % second, 10 % third or later); existing enrolments never change; never more than 10 %. Percentages are configuration; each enrolment and invoice shows the discount and which siblings count.
- **FR-010**: Admins MUST be able to adjust an amount by hand, keeping computed amount, adjustment, author and reason.
- **FR-010a**: Admins MUST be able to change programme, duration and days a week; before the invoice the price is recomputed, after the invoice only FR-010 applies.
- **FR-012**: There is **no free-class deduction** in the semester price. The Kids page MUST tell families new to the academy that the first trial class is free and is arranged by contacting the academy (contact page or WhatsApp).

**Registration form**

- **FR-028**: The Kids section of the new website MUST have a registration form with the questions of the academy's paper form, for one child and with "Add a sibling" up to three children:
  - Parent or legal guardian: full name, relationship (father, mother, legal guardian), address, postcode and city, phone, email, billing address if different (pre-filled from the profile where known).
  - Emergency contact: full name, relationship to the child, phone.
  - Each child: full name, date of birth, age (computed), school attended, padel experience (none, under one year, one to two years, over two years, plays or played competitions), other sports or remarks, training programme (decision 14), preferred days Monday–Friday (optional, informative), duration and days a week (FR-005a), medical or important information (no / yes + details), photo/video consent (yes / no, no default).
  - Conditions: the full conditions text for the semester (whole-semester commitment, no refund, no 48-hour rule, make-up only with a doctor's certificate in the same semester, group placement, data use), and three required boxes: "the information is correct and I am authorised to register the child(ren)", "I accept the registration, payment and attendance conditions", "I have stated the photo/video choice for each child".
  - Signature: typed full name and place; date and time recorded automatically. No drawn signature.
- **FR-029**: On submit, the system MUST produce one PDF of the registration and email it to the academy and to the parent. Medical information is only in that PDF and visible in the application only to Admins and to the parent who entered it.
- **FR-030**: The children MUST be saved on the parent's profile (new ones created, existing ones updated), reusing the existing children.
- **FR-031**: After submit the flow MUST continue directly to step 2 without asking again for anything already given.
- **FR-032**: The form, its messages, the parent's email and the PDF MUST be in the language the parent is using on the website (the five languages of `/new`).
- **FR-033**: Every registration PDF MUST be stored privately and downloadable by Admins from the Admin panel, and by the parent for their own registrations.
- **FR-034**: Admins MUST be able to download, at any time, a spreadsheet (opens in Excel) of all registered children for a chosen semester or year, one row per child with every form field plus enrolment status, groups, sessions and amount; it always reflects all registrations up to that moment.

**Purchase**

- **FR-011**: In step 2 the parent chooses the open semester and, per child, the start week among the weeks that still count (earliest: the next week not started yet; before the semester, the first week). The product comes from the form. Several children in one purchase. Parents with registered children can also start step 2 from the profile.
- **FR-013**: Before confirming the parent sees per child: programme, product, start week, estimated sessions, price per session, sibling discount, estimated total, the note that the exact amount comes with the invoice after the days are assigned, and the rules (days chosen by the academy, no make-up except doctor's certificate, no refund, no cancellation once bought).
- **FR-014**: Consent and conditions acceptance with date and time are linked to the enrolments.
- **FR-015**: The parent never chooses day, time or group.
- **FR-016**: A child cannot have two live enrolments in the same semester.
- **FR-017**: Ownership is checked on the server for every read and write.
- **FR-018**: The existing website (`/`) gains no Kids purchase.

**Assignment, invoice, payment follow-up**

- **FR-019**: Admins see the Kids enrolments by semester and status with age, programme, experience, preferred days and product, and assign one Kids group per weekday bought, of matching duration. Changes are audited.
- **FR-020**: The parent is told the groups, days and times on the profile and by email (in their language).
- **FR-021**: One invoice per enrolment through the existing Bexio flow, issued automatically when the days are assigned, with legal entity CAG Padel Academy GmbH. No invoice without assigned days.
- **FR-021a**: If the parent gave a billing address different from their address, the invoice MUST be addressed to the billing address.
- **FR-022**: When the semester invoice is fully paid, the enrolment becomes active automatically, once, audited. Partial, cancelled or credited invoices do not activate it.
- **FR-023**: Statuses: waiting for group, waiting for payment, active, ended (semester over), cancelled. Only an Admin cancels.
- **FR-035**: If the semester invoice is not fully paid **20 days** after it was issued, the parent MUST receive **one** reminder email in their language with the amount and the late-fee rule.
- **FR-036**: If it is still not fully paid **one month** after it was issued, the system MUST issue **one** late-fee invoice for that enrolment through the same Bexio flow (amount: see Assumptions). No further reminders, fees or invoices follow.
- **FR-037**: The Admin MUST see for each enrolment whether the reminder was sent and whether a late fee was issued.

**Parent profile**

- **FR-024**: The profile shows each child's enrolments of the current and next semester (status, programme, product, start week, groups and days, sessions, amount, invoice status, registration PDF).
- **FR-025**: A parent who is also an adult student sees both on the same profile.
- **FR-026**: The parent cannot cancel a bought semester; they can mark "will not continue next semester" and undo it before that semester opens.

**Missed sessions**

- **FR-027**: No 48-hour rule for Kids. Missed sessions are not made up or refunded. Only with a doctor's certificate may the Admin grant a make-up by hand, in the same semester and a group of the same level. Parents cannot cancel sessions or book make-ups in this feature.

### Key Entities

- **Kids semester** with **dates without training** (ranges with reason).
- **Kids product**: duration × days a week, price and Club share per session; allowed programmes.
- **Programme**: one of the seven training programmes; decides which products are allowed.
- **Child**: existing parent-owned child, reused.
- **Kids registration**: one form submission (1–3 children): guardian, relationship, billing address, emergency contact, per-child answers, conditions boxes, typed signature, place, date/time, language, PDF.
- **Kids enrolment**: one child, one semester, one product: start week, sessions, prices, discount, total, shares, status, groups and weekdays, invoice, reminder and fee state, audit history.
- **Group**: existing group, marked as Kids.
- **Invoice**: existing Bexio document; the semester invoice and, if needed, one late-fee invoice.

## Success Criteria *(mandatory)*

- **SC-001**: By early January 2027 a parent completes registration and purchase on the new website in under 10 minutes for one child, without contacting the academy.
- **SC-002**: Every invoiced amount equals price per session × chargeable sessions minus the sibling discount, to the cent, in all test scenarios.
- **SC-003**: No holiday week and no date without training is ever charged.
- **SC-004**: 100 % of fully paid semester invoices activate their enrolment without Admin action.
- **SC-005**: Autumn 2026 gives 17 sessions per weekday; spring 2027 gives 20 / 22 / 22 / 20 / 19 (Mon–Fri).
- **SC-006**: A parent never sees or changes another family's child, enrolment or PDF (server-side tests).
- **SC-007**: The Admin needs one action per enrolment (assign) for price, invoice, reminder, fee and activation to follow automatically.
- **SC-008**: Every registration is in the downloadable spreadsheet and has its PDF in the Admin panel within one minute of submission.

## Assumptions

> **Confirmed (product owner, 2026-12-07):** The late fee is **10 % of the semester invoice amount**, issued as one separate invoice when the invoice is still unpaid one month after it was issued.

> **Assumption:** "One month after the invoice" means 30 days after the invoice date; "20 days" is counted the same way. The late fee does not cancel the enrolment.

> **Assumption:** The reminder and fee go only to the semester invoice, not to the late-fee invoice.

> **Confirmed (product owner, 2026-12-07):** Semester start and end are the school's first and last school day (spring 2027: 04.01–02.07.2027; autumn 2027: 09.08–23.12.2027). The Admin can change them before opening the semester.

> **Assumption:** The academy email address for registrations is the one already printed on invoices (`info@agcpadel.com`) unless the product owner names another.

> **Assumption:** The spreadsheet is a CSV file prepared for Excel (semicolon-separated, UTF-8 with accents), generated when the Admin presses "Download", so it always includes everyone. A real `.xlsx` file is possible later if needed.

> **Assumption:** Each semester is bought separately; children who continue are offered "enrol for next semester", nothing is bought automatically.

> **Assumption:** The earliest start week is the next week not started yet.

> **Assumption:** One invoice per child, not per family.

## Dependencies

- **New website on `main`** (Track B in the plan).
- **Feature 012** merged; new migrations start after `0028`.
- **Bexio** existing integration; a second Bexio contact may be needed for a different billing address (plan).
- **Calendar data** above; the Admin confirms it in the panel.

## Out of Scope

- Session cancellation and make-up booking (F1.21).
- Full F1.19 engine (session generation per group, calendar freeze, coach rosters).
- Refunds or parent cancellation of a semester.
- Automatic group assignment.
- Booking the free trial class on the website.
- Monthly payment, card payment, Stripe.
- Any Kids purchase on the existing website.
