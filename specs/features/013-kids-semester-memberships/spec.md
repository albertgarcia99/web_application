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
| D1 | Issue #26 F1.21: valid cancellation ≥ 48 h creates a Recovery | Product owner + `/new` Kids text: no make-up except doctor's certificate | **Open → Q1** |
| D2 | Issue #25 F1.20 + Junior forms: sibling discount 5 % (2nd child), 10 % (3rd child) | Product owner decisions and `/new` Kids text do not mention it | **Open → Q3** |
| D3 | Decision 2 + 4: price from real sessions, days assigned later by Admin | Public holidays fall on specific weekdays (e.g. Easter Monday, Ascension Thursday, Whit Monday), so two children with the same product can have a different number of sessions depending on their days | **Open → Q2** |
| D4 | Task: "buy from the new website `/new`" | `/new` is not on `main` yet (branch `sdd/new-frontend-content`) | Dependency, see *Dependencies* |
| D5 | Issue #24 F1.19: full calendar engine with exception types, preview, freeze, session generation | Deadline January 2027 | This feature builds only what pricing needs (semester dates + non-teaching dates), see FR-001–FR-004 |

## Clarifications

### Session 2026-12-06

- Q1 (D1, missed sessions): [NEEDS CLARIFICATION: For Kids, does the academy follow the "no make-up except doctor's certificate" rule (as written on the new website) and set aside the 48-hour recovery rule of issue #26, or does #26 still apply?]
- Q2 (D3, price when days are not known yet): [NEEDS CLARIFICATION: Since the Admin assigns the days after the purchase, and some public holidays fall on specific weekdays, when is the final price fixed and the invoice sent?]
- Q3 (D2, siblings): [NEEDS CLARIFICATION: Does the 5 % / 10 % sibling discount of issue #25 apply to the semester price?]

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A parent buys the semester for a child (Priority: P1)

A signed-in parent opens Kids on the new website, sees the six products (60 or 90 minutes × 1, 2 or 3 days a week) for the next open semester, picks one, picks one of their children (or adds a new child), chooses from which week the child starts, accepts the terms and the photo/video choice, and sees the number of sessions and the price before confirming. After confirming, the enrolment exists, the academy is told, and the parent sees it on their profile as "waiting for group".

**Why this priority**: This is the whole purpose: in January 2027 the new website must take Kids enrolments.

**Independent Test**: As a parent with one child, buy "60 min, 1 day a week" for spring 2027 starting in the first week. The enrolment appears on the parent's profile and in the Admin list, with the session count and price shown before confirming.

**Acceptance Scenarios**:

1. **Given** an open semester with N sessions per weekly day, **When** a parent buys "60 min, 1 day a week" from the first week, **Then** the parent sees N sessions and N × CHF 25.00 (subject to FR-012 and Q2/Q3) before confirming.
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

1. **Given** an enrolment whose price is final (see Q2), **When** the invoice is issued, **Then** it contains one line per child for the semester, with the number of sessions, the price per session, any deduction (first free class, sibling discount if Q3 = yes) and the total.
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
- The chosen start week contains a public holiday on the child's (not yet known) day: handled by Q2.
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
- **FR-006**: The semester amount MUST be: price per session × number of chargeable sessions, where chargeable sessions are those from the chosen start week to the end of the semester, for the number of days a week bought. Final rule for which weekdays are counted: see Q2.
- **FR-007**: The system MUST also keep, per enrolment, the Club share (CHF 5.00 per session for 60 minutes, CHF 7.50 for 90 minutes) and the Academy share (the rest), for the academy's accounting; these are not shown to parents.
- **FR-008**: Amounts MUST be exact to the cent and stored as money values (never text).
- **FR-009**: Sibling discount: see Q3.
- **FR-010**: Admins MUST be able to adjust an enrolment's amount by hand, keeping the computed amount, the adjustment, who made it and why.

**Buying from the new website**

- **FR-011**: The Kids page of the new website MUST let a signed-in parent buy one of the six products for one of their children for an open semester, choosing the start week among the weeks that still count (the earliest being the next week that has not started yet; before the semester starts, the first week).
- **FR-012**: A child's **first Kids class is free**: on the child's first-ever Kids enrolment, the price of one session is deducted from the semester amount. Later enrolments of the same child get no deduction.
- **FR-013**: Before confirming, the parent MUST see: product, child, semester, start week, number of sessions, price per session, deductions, total, and the rules (fixed days chosen by the academy, no make-up of missed sessions as decided in Q1, no refund after payment).
- **FR-014**: The purchase MUST record the parent's acceptance of the terms and the per-child photo/video consent, with date and time.
- **FR-015**: The purchase MUST NOT ask the parent for a day or a group.
- **FR-016**: A child MUST NOT have two live enrolments in the same semester.
- **FR-017**: Ownership MUST be checked on the server: a parent can only enrol, see or un-enrol their own children.
- **FR-018**: The existing website (`/`, not `/new`) MUST NOT gain any Kids purchase.

**Assignment, invoice and activation**

- **FR-019**: Admins MUST see a list of Kids enrolments by semester and status, and assign each one a group of matching duration and exactly as many weekdays as bought. Group changes after assignment MUST be audited.
- **FR-020**: The parent MUST be told (on the profile, and by email using the academy's existing notification channel) when the group and days are assigned.
- **FR-021**: The system MUST issue one invoice per enrolment for the semester through the existing invoice/Bexio flow, at the moment decided in Q2. The invoice MUST show the legal entity CAG Padel Academy GmbH.
- **FR-022**: When the invoice is confirmed fully paid, the enrolment MUST become active automatically, once, with an audit entry. Partial, cancelled or credited invoices MUST NOT activate it and MUST be visible to the Admin.
- **FR-023**: Enrolment statuses MUST be at least: waiting for group, waiting for payment, active, ended (semester over), cancelled.

**Parent profile**

- **FR-024**: The new website profile MUST show the parent's children and, for each, the enrolment of the current and next semester: status, product, start week, group and days (once assigned), sessions, amount and invoice status.
- **FR-025**: A parent who is also an adult student MUST see their own adult membership and their children's enrolments on the same profile, with one sign-in.
- **FR-026**: The parent MUST be able to un-enrol a child from the profile, with the effects of User Story 5.

**Missed sessions**

- **FR-027**: Missed-session rule for Kids: see Q1. Whatever the answer, a make-up is only possible within the **same semester** (issues #23/#26 and the website text agree on that).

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

> **Assumption:** Only one child is enrolled per purchase; siblings are enrolled one after the other (the sibling discount, if any, still applies — Q3).

> **Assumption:** Prices for spring 2027 are the same as in issue #25. Changing prices later does not change enrolments already made.

> **Assumption:** Parent emails use the academy's existing notification channel and the same five website languages as the rest of `/new` where those texts already exist; new texts are written in English first.

## Dependencies

- **New website on `main`.** `/new` is on branch `sdd/new-frontend-content` and is not on `main`. For parents to buy in January 2027, the new website must be merged to `main` (or this feature must be built on top of it). The plan must state the order. > TODO: decide in the plan.
- **Feature 012 (adult automatic membership, PR #4).** Not merged yet; its migration `0028` is already applied in production. This feature does not depend on it, but both touch the payment check that activates something on a paid invoice; the plan must avoid conflicts. New migrations of this feature start after `0028`.
- **Spring 2027 calendar.** Someone at the academy must give the dates without training for spring 2027 (Villmergen school holidays and public holidays) before the semester is opened for sale.
- **Bexio.** Uses the existing invoice integration; no new payment provider.

## Out of Scope

- Booking make-up sessions through the system (F1.21) — beyond the rule decided in Q1.
- The full F1.19 engine: session generation per group, calendar freeze workflow, coach rosters per Kids session.
- Registering two or three siblings in a single form submission (issue #23); they are enrolled one by one.
- Automatic group assignment.
- Monthly payment, card payment, Stripe.
- Any Kids purchase on the existing website.
