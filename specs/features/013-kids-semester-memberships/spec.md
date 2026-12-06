# Feature Specification: Kids semester enrolment bought from the new website

**Feature Branch**: `sdd/013-kids-semester-memberships`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Que los padres puedan comprar el abono semestral de niños desde la web nueva (`/new`, sección Kids), no en la web actual. Listo para enero de 2027. Seis productos: 60 o 90 minutos × 1, 2 o 3 días por semana." Plus the product owner's decisions of 2026-12-06 (see *Context and decisions*).

> **Forward spec (delta).** Source issues in `AGCPadelAcademy/web_application`: #23 F1.18 Kids Semesters (owner of the child's semester enrolment and "Register Child"), #24 F1.19 Kids Academic Calendar, #25 F1.20 Kids Pricing Engine, #26 F1.21 Kids Cancellations & Recoveries. This feature delivers the **smallest slice of F1.18 + F1.19 + F1.20** that lets a parent buy a semester for a child and pay it by invoice. It does not build the full F1.19 session engine or F1.21 cancellation/recovery booking.
>
> Living specs reused as-is: children and the parent's Children area come from [`010-padel-camps`](../010-padel-camps/spec.md) (F1.25, table of parent-owned children, migrations `0014`/`0016`); invoicing and Bexio payment confirmation come from [`007-bexio-integration`](../007-bexio-integration/spec.md) (F1.03); Groups come from [`011-adult-memberships`](../011-adult-memberships/spec.md) (F1.09). The adult "purchase → automatic membership" pattern of `012-membership-auto-enrollment` (branch `sdd/012-membership-auto-enrollment`, PR #4, migration `0028` applied in production) is used only as a reference pattern; this feature does not touch its files.

## Context and decisions

### What exists on 2026-12-06 (confirmed from source)

- `main` has a **children** model owned by the parent (first/last name, date of birth, padel level, allergies, emergency contact, avatar, archived flag) and the pages `/children` and `/children/:childId`. Children are used today only for camp registrations.
- `main` has **no** Kids semester, Kids enrolment, academic calendar, school-holiday list or Kids pricing. Nothing in `src/` or `supabase/` implements F1.18–F1.21.
- `main` has **Groups** (F1.09, migration `0024`), used by adult memberships.
- The **new website** (`/new`, pages `NewKidsPage`, `NewChildrenPage`, `NewProfilePage`, texts in `newContent.js` in five languages) is **not on `main`**. It lives on branch `sdd/new-frontend-content` of `origin`, which was branched from an older `main` (it does not contain migrations `0024`–`0027`). The Kids page there already shows the semester rules, the price-per-session table, the "missed sessions" rule and the "first class free" rule, but has no way to buy.

### Product owner decisions (2026-12-06, not to be asked again)

1. Kids pay **once per semester**, never monthly. Semesters: **January–July** (spring) and **August–December** (autumn). In summer there are only camps. **School holidays and public holidays are never charged.**
2. Price **per session** (issue #25): 60 min → CHF 25.00 / 22.50 / 20.00 with 1 / 2 / 3 days a week; 90 min → CHF 37.50 / 35.00 / 32.50. The semester total comes from the **real number of sessions** in that semester's calendar (issue #24; autumn 2026 = 17 sessions per weekly day, ending 18-12-2026).
3. **Joining mid-semester**: when buying, the parent chooses **from which week** the child starts. The price drops automatically by removing the sessions before that week.
4. Parents **do not choose day or group**. The academy (Admin) assigns them. Days and group stay fixed for the whole semester.
5. Parents **enrol and un-enrol** their child from their own profile, where they see their children. A parent who is also an adult student manages everything from the same profile.
6. Missed sessions are **not made up**, except in exceptional cases with a doctor's certificate. This **contradicts issue #26 F1.21** (≥ 48 h cancellation → recovery). See Q1.
7. A child's **first Kids class is free** (only the first).
8. Payment by **bank transfer / Bexio invoice**, no Stripe, no card.

### Discrepancies found (documentation vs. code vs. decisions)

| # | Source A | Source B | Status |
|---|---|---|---|
| D1 | Issue #26 F1.21: valid cancellation ≥ 48 h creates a Recovery | Product owner + `/new` Kids text: no make-up except doctor's certificate | **Resolved (Q1)**: the 48-hour rule does not exist for Kids. #26 is superseded on this point for Kids. |
| D2 | Issue #25 F1.20 + Junior forms: sibling discount 5 % (2nd child), 10 % (3rd child), applied per child | Product owner decisions and `/new` Kids text did not mention it | **Resolved (Q3)**: discount applies, but on the **family total** of the semester (5 % with two children, 10 % with three or more), whatever products they have. Differs from #25's per-child wording. `/new` Kids text must mention it. |
| D3 | Decision 2 + 4: price from real sessions, days assigned later by Admin | Public holidays fall on specific weekdays (e.g. Easter Monday, Ascension Thursday, Whit Monday), so two children with the same product can have a different number of sessions depending on their days | **Resolved (Q2)**: a holiday is deducted only if it falls on the child's assigned day. The final price is therefore fixed when the Admin assigns the days. |
| D4 | Task: "buy from the new website `/new`" | `/new` is not on `main` yet (branch `sdd/new-frontend-content`) | Dependency, see *Dependencies* |
| D5 | Issue #24 F1.19: full calendar engine with exception types, preview, freeze, session generation | Deadline January 2027 | This feature builds only what pricing needs (semester dates + non-teaching dates), see FR-001–FR-004 |

## Clarifications

### Session 2026-12-06

- Q1 (D1, missed sessions): Does the 48-hour recovery rule of issue #26 apply to Kids? → A: Option A. "No existe la regla de 48 horas para niños." Missed sessions are not made up, except exceptional cases with a doctor's certificate, always within the same semester (FR-027).
- Q2 (D3, price when days are not known yet): When is the final price fixed? → A: "Si cae en festivo se tiene que descontar del precio, si viene en ese día." A date without training is deducted only when it falls on one of the child's assigned weekdays. Since the days are known only after the Admin assigns them, the parent sees an estimated price when buying, and the invoice with the exact price is issued after the assignment (FR-006, FR-013, FR-021).
- Q3 (D2, siblings): Does the sibling discount apply? → A: Yes, on the family total: "si vienen los 3 niños, al precio total de los 3 niños, da igual cuál sea el abonamiento, se hace un 10% de descuento." Two children in the same semester → 5 % off the total of both; three or more → 10 % off the total of all (maximum 10 %), whatever product each child has (FR-009).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A parent buys the semester for a child (Priority: P1)

A signed-in parent opens Kids on the new website, sees the six products (60 or 90 minutes × 1, 2 or 3 days a week) for the next open semester, picks one, picks one of their children (or adds a new child), chooses from which week the child starts, accepts the terms and the photo/video choice, and sees the number of sessions and the price before confirming. After confirming, the enrolment exists, the academy is told, and the parent sees it on their profile as "waiting for group".

**Why this priority**: This is the whole purpose: in January 2027 the new website must take Kids enrolments.

**Independent Test**: As a parent with one child, buy "60 min, 1 day a week" for spring 2027 starting in the first week. The enrolment appears on the parent's profile and in the Admin list, with the session count and price shown before confirming.

**Acceptance Scenarios**:

1. **Given** an open semester with N sessions per weekly day, **When** a parent buys "60 min, 1 day a week" from the first week, **Then** the parent sees an estimated N sessions and N × CHF 25.00 (with the deductions of FR-009 and FR-012) before confirming, and is told that the exact amount is fixed when the academy assigns the day, because a public holiday on that day is deducted.
2. **Given** the same semester, **When** the parent chooses to start in a later week, **Then** the sessions of the weeks before it are removed from the count and the price drops accordingly; weeks that are entirely school holidays never count.
3. **Given** a parent who is not signed in, **When** they press "Enrol" on a product, **Then** they are asked to sign in or create an account and come back to the same product.
4. **Given** a parent with no child on their profile, **When** they start the purchase, **Then** they can add the child (name, date of birth, emergency contact, allergies/medical notes) in the same flow.
5. **Given** a child who already has a live enrolment (waiting for group, waiting for payment or active) in the same semester, **When** the parent tries to buy again for that child, **Then** the purchase is refused with a clear message.
6. **Given** a parent tries to enrol a child that belongs to another parent (for example by changing an identifier), **Then** the server refuses it.

---

### User Story 2 - The academy assigns group and days (Priority: P1)

The Admin sees the list of new Kids enrolments, assigns each one to a Kids group of the right duration (60 or 90 minutes) and to the right number of weekdays (1, 2 or 3), and the parent is told the days and group. Days and group stay fixed for the semester; only an Admin can change them.

**Why this priority**: Parents do not choose days, so without assignment no child can train.

**Independent Test**: As Admin, open a "waiting for group" enrolment for "90 min, 2 days", assign a 90-minute group on Tuesday and Thursday. The parent's profile now shows the group and the days.

**Acceptance Scenarios**:

1. **Given** an enrolment for "90 min, 2 days", **When** the Admin assigns a group, **Then** only 90-minute groups can be chosen and exactly two weekdays must be set.
2. **Given** an assigned enrolment, **When** the parent opens their profile, **Then** they see the group, the weekdays and the start week, and cannot change them.
3. **Given** an assigned enrolment, **When** the Admin changes the group or days mid-semester, **Then** the change is recorded with who did it, when and why.

---

### User Story 3 - The parent receives one invoice and pays by transfer (Priority: P1)

The parent receives **one invoice for the semester** for that child, from the academy's existing invoice system (Bexio, legal entity CAG Padel Academy GmbH), and pays it by bank transfer. When the payment is confirmed, the enrolment becomes **active** without the Admin doing anything.

**Why this priority**: The academy must be paid for the semester; this is the money part of the January 2027 goal.

**Independent Test**: Take an enrolment through to invoice, mark the invoice paid in Bexio. After the next payment check the enrolment is active and the parent's profile says so. A partial payment leaves it waiting for payment.

**Acceptance Scenarios**:

1. **Given** an enrolment whose group and days have just been assigned, **When** the invoice is issued, **Then** it contains the child, the semester, the number of sessions on the child's days (dates without training on those days removed), the price per session, any deduction (first free class, family sibling discount) and the total.
5. **Given** a family with two children enrolled in the same semester (one "60 min, 1 day", one "90 min, 2 days"), **When** both are invoiced, **Then** the sum of both invoices is 5 % less than the sum of both full prices; with three children it is 10 % less.
6. **Given** a child whose day is Monday and a semester with Easter Monday and Whit Monday as public holidays, **When** the invoice is issued, **Then** those two Mondays are not charged; a sibling on Wednesday is charged all Wednesdays.
2. **Given** the invoice is confirmed fully paid, **When** the payment check runs, **Then** the enrolment becomes active once, with an audit entry naming the system as actor.
3. **Given** a partial payment, or an invoice that is cancelled or credited, **Then** the enrolment is not activated and the Admin sees it.
4. **Given** the same paid invoice is seen by several payment checks, **Then** the enrolment is activated once.

---

### User Story 4 - The parent sees and manages their children from one profile (Priority: P2)

On the new website profile, the parent sees each child with their enrolment for the current and next semester (status, product, group and days once assigned, sessions, amount, invoice status). A parent who is also an adult student sees their own adult membership and their children's enrolments on the same profile.

**Why this priority**: The product owner wants parents to manage enrolment from their own profile; it also reduces questions to the academy.

**Independent Test**: A parent who has an adult membership and two children, one enrolled and one not, sees all three on the same profile, each with the right status.

**Acceptance Scenarios**:

1. **Given** a parent with two children, **When** they open their profile, **Then** they see both children and each child's enrolment status.
2. **Given** a parent who is also an adult member, **When** they open their profile, **Then** their adult membership and their children's enrolments appear on the same page, under one sign-in.
3. **Given** another parent, **Then** they never see these children or enrolments.

---

### User Story 5 - The parent un-enrols a child (Priority: P2)

From the profile, the parent can un-enrol a child. Before payment it cancels the enrolment and its invoice. After payment it stops the child at the end of the semester, without refund (see Assumptions).

**Why this priority**: Decision 5 says parents enrol **and** un-enrol from their profile.

**Independent Test**: Un-enrol a child whose enrolment is waiting for payment: the enrolment is cancelled and the Admin sees that the invoice must be cancelled in Bexio (or it is cancelled automatically, as decided in the plan). Un-enrol an active child: the enrolment stays active until semester end and is not offered for the next semester.

**Acceptance Scenarios**:

1. **Given** an enrolment waiting for group or for payment, **When** the parent un-enrols, **Then** it is cancelled, nothing is owed, and the Admin is told.
2. **Given** an active (paid) enrolment, **When** the parent un-enrols, **Then** the parent is told before confirming that there is no refund, and the child is not re-enrolled for the next semester.
3. **Given** an un-enrolment, **Then** it is recorded with who did it and when.

---

### User Story 6 - The Admin prepares a semester (Priority: P1)

Before a semester opens, the Admin creates it with its start date, end date and the dates without training (school holidays of Villmergen, public holidays, academy closures). The system then shows, for each weekday, how many sessions the semester has, and which weeks count. The Admin opens the semester for sale when it is right.

**Why this priority**: Prices come from the real number of sessions. Without a semester, nothing can be sold. Spring 2027 must be prepared before the product owner's absence (19–27 December 2026).

**Independent Test**: Create "Autumn 2026" (start in August, end 18-12-2026, autumn school holidays excluded). The system shows 17 sessions for each weekday, matching the Junior form.

**Acceptance Scenarios**:

1. **Given** start and end dates and a list of dates without training, **When** the Admin saves the semester, **Then** the system shows the session count per weekday and the list of excluded dates with their reason.
2. **Given** two exclusions on the same date, **Then** the date is excluded once.
3. **Given** a semester open for sale with enrolments, **When** the Admin edits its dates or exclusions, **Then** prices of enrolments already invoiced do not change, and the change is recorded.
4. **Given** a non-Admin user, **Then** they cannot create or change semesters.

---

### Edge Cases

- A parent buys after the last week of the semester has started: the semester is no longer offered; the next one is, if it is open.
- A parent buys for spring before spring is open: only open semesters are offered.
- The chosen start week contains a public holiday: it is deducted only if it falls on the child's assigned day (Q2); the estimate shown at purchase may therefore be slightly higher than the final invoice, never lower.
- A sibling is enrolled after a brother or sister has already been invoiced: the family discount for the whole family is applied on the new child's invoice (see Assumptions), so the family total is right without changing the invoice already sent.
- One of the siblings is un-enrolled before payment: the family discount is recalculated for the remaining children whose invoices are not yet issued.
- A child turns out to need a different duration (the coaches advise 90 instead of 60 minutes): only an Admin changes the product; the price difference is handled by hand by the Admin (credit or extra invoice), as with any manual adjustment.
- No group with free places exists for the requested product: the enrolment stays "waiting for group" and the Admin sees it; the parent is never invoiced for a child without a group.
- The parent archives or tries to delete a child with an enrolment: deleting is refused (enrolment history is kept), as already happens with camp registrations.
- An invoice cannot be created in Bexio: the enrolment is not lost, it stays waiting and the Admin sees the error.
- The semester crosses the change of year (it does not: semesters are January–July and August–December).
- Price per session × sessions gives cents (for example 17 × 22.50 = 382.50): amounts are kept exact to the cent, never rounded to francs.

## Requirements *(mandatory)*

### Functional Requirements

**Semester and calendar (minimal F1.18/F1.19)**

- **FR-001**: Admins MUST be able to create a Kids semester with a name, start date, end date and status (draft, open for sale, closed). Only Admins can create or change semesters.
- **FR-002**: Admins MUST be able to record dates without training for a semester, each with a reason (school holiday, public holiday, academy closure, other). Holiday dates MUST NOT be hard-coded in the application.
- **FR-003**: The system MUST compute, for each weekday, the number of real sessions of the semester (dates of that weekday between start and end, minus dates without training), and the list of weeks that contain at least one session. A week with no session never counts and is never charged.
- **FR-004**: The session counts that an invoice is based on MUST be kept with the enrolment, so a later change to the semester never changes an invoice already issued.

**Products and pricing (minimal F1.20)**

- **FR-005**: The system MUST offer six Kids products per open semester: 60 or 90 minutes × 1, 2 or 3 days a week, with the prices per session of decision 2. Prices MUST be configuration, not constants spread through the screens, and the price used MUST be kept with each enrolment.
- **FR-006**: The semester amount MUST be: price per session × number of chargeable sessions, where chargeable sessions are the dates of the child's **assigned weekdays** from the chosen start week to the end of the semester, minus the dates without training that fall on those weekdays. Before the days are assigned, the system MUST show an estimate (based on the weekday with the most sessions, so the final price is never higher than the estimate).
- **FR-007**: The system MUST also keep, per enrolment, the Club share (CHF 5.00 per session for 60 minutes, CHF 7.50 for 90 minutes) and the Academy share (the rest), for the academy's accounting; these are not shown to parents.
- **FR-008**: Amounts MUST be exact to the cent and stored as money values (never text).
- **FR-009**: Family sibling discount: when a parent has two children with live enrolments in the same semester, the total of their semester amounts MUST be reduced by 5 %; with three or more children, by 10 % (never more than 10 %). It applies whatever product each child has, after the first-free-class deduction. The percentages MUST be configuration, and each invoice MUST show the discount applied and the children it counts.
- **FR-010**: Admins MUST be able to adjust an enrolment's amount by hand, keeping the computed amount, the adjustment, who made it and why.

**Buying from the new website**

- **FR-011**: The Kids page of the new website MUST let a signed-in parent buy one of the six products for one of their children for an open semester, choosing the start week among the weeks that still count (the earliest being the next week that has not started yet; before the semester starts, the first week).
- **FR-012**: A child's **first Kids class is free**: on the child's first-ever Kids enrolment, the price of one session is deducted from the semester amount. Later enrolments of the same child get no deduction.
- **FR-013**: Before confirming, the parent MUST see: product, child, semester, start week, estimated number of sessions, price per session, deductions (first free class, family discount), estimated total, a note that the exact amount comes with the invoice once the academy assigns the days, and the rules (fixed days chosen by the academy, no make-up of missed sessions except a doctor's certificate, no refund after payment).
- **FR-014**: The purchase MUST record the parent's acceptance of the terms and the per-child photo/video consent, with date and time.
- **FR-015**: The purchase MUST NOT ask the parent for a day or a group.
- **FR-016**: A child MUST NOT have two live enrolments in the same semester.
- **FR-017**: Ownership MUST be checked on the server: a parent can only enrol, see or un-enrol their own children.
- **FR-018**: The existing website (`/`, not `/new`) MUST NOT gain any Kids purchase.

**Assignment, invoice and activation**

- **FR-019**: Admins MUST see a list of Kids enrolments by semester and status, and assign each one a group of matching duration and exactly as many weekdays as bought. Group changes after assignment MUST be audited.
- **FR-020**: The parent MUST be told (on the profile, and by email using the academy's existing notification channel) when the group and days are assigned.
- **FR-021**: The system MUST issue one invoice per enrolment for the semester through the existing invoice/Bexio flow, automatically when the Admin assigns the group and days (that is when the price becomes exact). No invoice is issued for a child without assigned days. The invoice MUST show the legal entity CAG Padel Academy GmbH.
- **FR-022**: When the invoice is confirmed fully paid, the enrolment MUST become active automatically, once, with an audit entry. Partial, cancelled or credited invoices MUST NOT activate it and MUST be visible to the Admin.
- **FR-023**: Enrolment statuses MUST be at least: waiting for group, waiting for payment, active, ended (semester over), cancelled.

**Parent profile**

- **FR-024**: The new website profile MUST show the parent's children and, for each, the enrolment of the current and next semester: status, product, start week, group and days (once assigned), sessions, amount and invoice status.
- **FR-025**: A parent who is also an adult student MUST see their own adult membership and their children's enrolments on the same profile, with one sign-in.
- **FR-026**: The parent MUST be able to un-enrol a child from the profile, with the effects of User Story 5.

**Missed sessions**

- **FR-027**: For Kids there is **no 48-hour cancellation/recovery rule**. Missed sessions are not made up and not refunded. Only in exceptional cases with a doctor's certificate may the Admin grant a make-up, by hand, within the **same semester** and in a group of the same level. This feature does not let parents cancel sessions or book make-ups.

### Key Entities

- **Kids semester**: a period (spring or autumn of a year) with start date, end date, status and its dates without training. Owns the session counts per weekday.
- **Date without training**: a date in a semester with its reason (school holiday, public holiday, academy closure, other).
- **Kids product**: duration (60/90 min) × days a week (1/2/3) with a price per session and a Club share per session; configuration, with the version used kept on each enrolment.
- **Child**: existing parent-owned child (from F1.25 camps). Reused, not duplicated.
- **Kids enrolment**: one child in one semester with one product: parent, start week, chargeable sessions, price per session, deductions, total, Club and Academy shares, terms and photo/video consent, status, assigned group and weekdays, invoice link, audit history.
- **Group**: existing group (F1.09), used for Kids groups with a duration.
- **Invoice**: existing billing document issued through Bexio; one per enrolment.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: By 1 January 2027, a parent can buy a spring 2027 Kids semester on the new website from start to confirmation in under 5 minutes, without contacting the academy.
- **SC-002**: For every enrolment, the invoiced amount equals price per session × chargeable sessions (minus the stated deductions) to the cent; 0 invoices differ from that rule in the test scenarios.
- **SC-003**: No school-holiday week and no date without training is ever charged.
- **SC-004**: 100 % of enrolments whose invoice is fully paid become active without Admin action, after the next payment check.
- **SC-005**: Autumn 2026 entered as a semester gives 17 sessions per weekday and ends 18-12-2026, matching the Junior form.
- **SC-006**: A parent never sees or changes another parent's child or enrolment (verified by server-side tests).
- **SC-007**: The Admin needs at most one action per enrolment (assign group and days) for the rest to happen automatically (price, invoice, activation).

## Assumptions

> **Assumption:** The first free class (decision 7) is applied as a one-session deduction on the child's first-ever Kids enrolment (FR-012). If the academy prefers to run the free trial as a separate class booked before buying, FR-012 changes; no other requirement does.

> **Assumption:** Un-enrolling after payment gives no refund and stops the child at semester end (the website already says missed sessions are not refunded). Before payment, un-enrolling costs nothing.

> **Assumption:** Each semester is bought separately. Children active in one semester are offered a quick "enrol again" for the next one, but nothing is bought or invoiced automatically.

> **Assumption:** The earliest start week is the next week that has not started yet, so a parent never pays for a session that may already have passed in the current week.

> **Assumption:** Only one child is enrolled per purchase; siblings are enrolled one after the other, and the family discount (FR-009) still applies to all of them.

> **Assumption:** Siblings are not always invoiced at the same moment (the Admin assigns them one by one). Each new invoice is computed so that the family's total for the semester equals the full total of all its children minus the family percentage, minus what was already invoiced. Invoices already sent are never changed. If a sibling is un-enrolled after another child's invoice was issued with the discount, the academy does not claim the difference back.

> **Assumption:** Prices for spring 2027 are the same as in issue #25. Changing prices later does not change enrolments already made.

> **Assumption:** Parent emails use the academy's existing notification channel and the same five website languages as the rest of `/new` where those texts already exist; new texts are written in English first.

## Dependencies

- **New website on `main`.** `/new` is on branch `sdd/new-frontend-content` and is not on `main`. For parents to buy in January 2027, the new website must be merged to `main` (or this feature must be built on top of it). The plan must state the order. > TODO: decide in the plan.
- **Feature 012 (adult automatic membership, PR #4).** Not merged yet; its migration `0028` is already applied in production. This feature does not depend on it, but both touch the payment check that activates something on a paid invoice; the plan must avoid conflicts. New migrations of this feature start after `0028`.
- **Spring 2027 calendar.** Someone at the academy must give the dates without training for spring 2027 (Villmergen school holidays and public holidays) before the semester is opened for sale.
- **Bexio.** Uses the existing invoice integration; no new payment provider.

## Out of Scope

- Parent cancellation of single sessions and booking make-up sessions through the system (F1.21); the 48-hour rule does not apply to Kids (Q1).
- The full F1.19 engine: session generation per group, calendar freeze workflow, coach rosters per Kids session.
- Registering two or three siblings in a single form submission (issue #23); they are enrolled one by one.
- Automatic group assignment.
- Monthly payment, card payment, Stripe.
- Any Kids purchase on the existing website.
