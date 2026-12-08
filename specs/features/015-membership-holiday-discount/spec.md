# Feature Specification: Holiday discount on the monthly adult membership invoice

**Feature Branch**: `sdd/015-membership-holiday-discount`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "Los festivos y días de vacaciones en los que la academia no da clase de adultos (festivos de Argovia, por ejemplo el 1 y 2 de enero) se descuentan de la cuota mensual." Cuántas sesiones y de qué grupo se descuentan, cómo se calcula, dónde se configuran los días y desde cuándo aplica quedan para `speckit-clarify`.

> **Forward spec (delta).** Related issue in `AGCPadelAcademy/web_application`: #22 *F1.17 — Academy Closures / Holidays*. Issue #22 lets the Admin define closures and explicitly **defers** "financial adjustment calculations" to pricing/financial work. This feature is that financial slice for **adult monthly memberships only**: a list of adult no-class days and the discount on the monthly invoice. It does **not** build the session/calendar engine of #15 (F1.10), session cancellation, booking blocks or calendar views from #22.
>
> Living specs reused as-is: adult memberships, Groups and the 1st-of-month charge from [`011-adult-memberships`](../011-adult-memberships/spec.md) (F1.09, migrations `0024`, `0028`); invoice creation in Bexio, the invoice email, the 20th reminder and the unpaid list from [`011-membership-automatic-collection`](../011-membership-automatic-collection/spec.md) (F1.26, `0025`, `0027`); Group management from [`014-group-management`](../014-group-management/spec.md) (`0029`). The Kids closures of [`013-kids-semester-memberships`](../013-kids-semester-memberships/spec.md) (`kids_semester_closures`, `0030`) are a **reference pattern only**; mixing adult and Kids closure data needs an explicit decision.

## Context

### What exists on 2026-12-08 (confirmed from source on `origin/main`)

- Each adult Membership has **one Group** and a fixed **monthly price** (`monthly_price_amount`, CHF). Each Group runs on **one weekday** at a fixed time and place.
- On the **1st of each month** (Europe/Zurich), the monthly job creates one **month charge** per Membership that is Active (or cancelled with an end date in that month), always for the **full monthly price**. The same job, if the previous month is still unpaid, adds a **10 % fee of the previous month's charge** and cancels the Membership.
- Each hourly collection run turns the month charge into **one Bexio invoice with one line** (the Membership label and the amount), emails it with the PDF, sends the 20th reminder and the Admin unpaid list.
- A charge amount **must be greater than zero** today.
- There is **no** list of adult no-class days, no adult closure screen and no session engine. The only closure list is the Kids one, tied to a Kids semester, with reasons such as school holiday, public holiday and academy closure.
- Adult Groups seeded in `0029` run **Monday to Friday** (Friday mornings 08:30 and 10:00; Monday–Thursday evenings). None on Saturday or Sunday. *(Seed only; the live list can differ and is checked in the plan.)*
- 25 adult members will receive their January 2027 invoice on **1 January 2027**. The January charge is created at about **00:05 Zurich time on 1 January**.

### Calendar facts that matter for the first month

- 1 January 2027 (*Neujahr*) is a **Friday**; 2 January 2027 (*Berchtoldstag*, not an official holiday in Bezirk Bremgarten) is a **Saturday**.
- January 2027 has **five Fridays** (1, 8, 15, 22, 29), five Saturdays and five Sundays, and four of every other weekday. So with the seeded Groups, only **Friday Groups** lose a class in January 2027, and they lose one of five.

> **Assumption:** "Festivo / día de vacaciones" means a whole calendar day on which the academy gives no adult class. Partial-day closures (only the evening, only one court) are out of scope.

## Clarifications

### Session 2026-12-08

- Q: Who gets the discount when a day has no class? → A: Only members whose Group has its class on that weekday (a Friday holiday discounts only Friday Groups; a Saturday holiday with no Saturday Group discounts nobody). No scope per Group or place.
- Q: How is each missed session valued? → A: Monthly price ÷ number of times the Group's weekday occurs in that month; discount = that value × missed sessions (CHF 100, January 2027, Friday Group, 1 Jan closed: 100 ÷ 5 × 1 = CHF 20 off, charge CHF 80).
- Q: Where are the adult no-class days kept? → A: A new Admin screen "Días sin clase (adultos)" with its own list, separate from the Kids closures, pre-filled with the official 2027 Aargau public holidays (Bezirk Bremgarten); the Admin reviews, adds academy holidays and removes days.
- Q: From when, and what about late changes? → A: From the January 2027 invoice. Once a month has been charged (from the 1st of that month, Zurich time), its days are locked on the screen and a notice says any correction is made by hand in Bexio. No automatic carry-over to the next month.
- Q: How does the discount show on the invoice, and what if the whole month is closed? → A: Two lines: the full monthly fee, then a negative line "holiday discount" naming the date(s) and "n of N sessions". If every session of the month is closed, no charge and no invoice are created for that month (never a CHF 0 invoice).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Members are not charged for classes the academy does not give (Priority: P1)

A member pays a monthly fee for a weekly class in a fixed Group. When the academy does not give that class on a day because of a public holiday or academy holiday, the January (and any later) invoice automatically comes out lower by the value of the missed class(es), without anyone editing invoices by hand.

**Why this priority**: This is the whole point of the feature and the first affected invoice goes out on 1 January 2027 to 25 members.

**Independent Test**: With a no-class day recorded on a member's Group weekday in month M, run the 1st-of-month job for M and check that the month charge, the Bexio invoice and the invoice email all show the reduced total, and that members not affected are charged the full price.

**Acceptance Scenarios**:

1. **Given** a Friday Group member with a monthly price P and 1 January 2027 recorded as a no-class day, **When** the January 2027 charge is created, **Then** the charge is P − P ÷ 5 (five Fridays in January 2027), e.g. CHF 80.00 for P = CHF 100.00.
2. **Given** a Monday Group member and the same no-class days (1 and 2 January 2027), **When** the January 2027 charge is created, **Then** the member is charged the full price P.
3. **Given** no no-class days in month M, **When** the charge for M is created, **Then** every member is charged exactly the monthly price, as today.
4. **Given** a discounted month charge, **When** the collection run creates the Bexio invoice and sends the email, **Then** the invoice total and the email total equal the discounted charge, and the invoice has two lines: the full monthly fee and a negative line "holiday discount" with the date(s) and "1 of 5 sessions".

---

### User Story 2 - The Admin records the no-class days (Priority: P1)

The Admin records, ahead of time, the days on which there is no adult class (Aargau public holidays, academy holidays), with a reason, so the monthly invoice can use them.

**Why this priority**: Without the days recorded, Story 1 has nothing to apply. The January 2027 days must be recorded before about 00:05 on 1 January 2027; the person is away from 19 to 27 December.

**Independent Test**: As Admin, open "Días sin clase (adultos)" and see the 2027 Aargau holidays already listed; add an academy holiday range; edit one future day and delete another; as a non-Admin, confirm the list cannot be changed.

**Acceptance Scenarios**:

1. **Given** an Admin, **When** they add a no-class day (date or date range, reason, optional note), **Then** it is saved and listed in date order.
2. **Given** an Admin, **When** they edit or remove a no-class day in a month whose charges were not yet created, **Then** the change is saved and that month's invoice uses the new list.
3. **Given** a no-class day in a month whose charges were already created, **When** the Admin tries to change or remove it, **Then** the day cannot be added, changed or removed, and the screen says that month is already invoiced and corrections are made by hand in Bexio.
4. **Given** a member or a visitor, **When** they try to read or change the list through the website or directly, **Then** they cannot change it.
5. **Given** the Admin uses the current website or the new website, **When** they open the Admin area, **Then** the no-class days screen is available in both (they share the Admin today).

---

### User Story 3 - The Admin can check what was discounted (Priority: P2)

The Admin can see, per member and month, the full price, the number of sessions discounted, the discount and the amount charged, to answer questions and reconcile with Bexio.

**Why this priority**: Useful for trust and support, but invoices are correct without it.

**Independent Test**: After the January 2027 charges are created, the Admin sees for a Friday member: full price, 1 session discounted, discount amount, charged amount.

**Acceptance Scenarios**:

1. **Given** month charges with and without a discount, **When** the Admin looks at a member's charges, **Then** each shows full price, sessions discounted, discount and charged amount.
2. **Given** a member, **When** they look at their own charges (where the website shows them today), **Then** they see the same breakdown for their own membership only.

### Edge Cases

- **Two no-class days in a row on different weekdays** (Fri 1 + Sat 2 January): each day only counts for Groups that would have had a class that day. A Saturday holiday with no Saturday Groups discounts nobody.
- **A date range** (e.g. Christmas holidays) counts every affected session in the range, split by month if it crosses a month end; each month's invoice only counts its own days.
- **The same day recorded twice** (or overlapping ranges) is counted once.
- **Every session of the month closed**: no charge and no invoice are created for that month; never a CHF 0 or negative charge. The next month's "previous month unpaid" check then finds nothing to collect for that month and does not cancel or add a fee.
- **Member who joins mid-month or whose membership ends mid-month**: the existing rules for who is charged in a month are unchanged; the discount only counts sessions inside the charged month. *(No pro-rating for joining dates is added by this feature.)*
- **Member who changes Group during the month**: the Group on the day the charge is created decides the weekday. *(Assumption, to confirm in plan.)*
- **Paused or cancelled members**: not charged today, so no discount applies.
- **Monthly job retried** on the same day: the charge is created once with the same discount (idempotent).
- **10 % late fee**: it is 10 % of the previous month's **charged** (already discounted) amount, because that is what the member owed. *(Assumption.)*
- **Day added after the month was charged**: not possible on the screen (the month is locked); any correction is made by hand in Bexio. The system never changes a charge or invoice already created.
- **Kids**: Kids semesters already deduct their own closures; this feature never changes Kids invoices.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST keep a list of **adult no-class days**: a date (or a start and end date), a reason (at least: public holiday, academy holiday, other) and an optional note, managed **only by Admins** on a new Admin screen "Adult no-class days" ("Días sin clase (adultos)"; the Admin area is in English today). This list is **separate from the Kids closures** and never changes them.
- **FR-001a**: The list MUST start **pre-filled with the days the academy closes for adults in 2027**, so January 2027 is covered even if nobody edits the list before the 1st. Product owner decision (2026-12-08): close only the major holidays almost nobody works in Switzerland; keep classes on the local Catholic holidays (Fronleichnam 27.05, Mariä Himmelfahrt 15.08, Allerheiligen 01.11) and on Mariä Empfängnis, because the coach is paid anyway. Days: Fri 01.01 Neujahr, Sat 02.01 Berchtoldstag*, Fri 26.03 Karfreitag, Mon 29.03 Ostermontag*, Thu 06.05 Auffahrt, Mon 17.05 Pfingstmontag*, Sun 01.08 Bundesfeiertag, Fri 24.12 Heiligabend*, Sat 25.12 Weihnachten, Sun 26.12 Stephanstag, Fri 31.12 Silvester* (* = reason "academy holiday": not official in Bezirk Bremgarten). Official status checked against the "Merkblatt Gesetzliche Feiertage im Kanton Aargau" (ag.ch, Bremgarten column; the club is in Villmergen, Bezirk Bremgarten). Days on Saturday or Sunday discount nobody while no adult Group runs on them. Later years are entered by the Admin.
- **FR-002**: Admins MUST be able to add, edit and remove no-class days in both websites' Admin area. Members and visitors MUST NOT be able to change them, enforced by the database, not only by the screen.
- **FR-003**: When the monthly charge for month M is created for a Membership, the system MUST count the **missed sessions**: the dates in M that fall on that Membership's Group weekday **and** on a no-class day. No-class days apply to every adult Group alike (no per-Group or per-place scope); other members are not discounted.
- **FR-004**: The month charge MUST be the monthly price minus a **discount** for the missed sessions, stored as money (CHF, two decimals), never below zero. **Discount = monthly price ÷ (number of dates in M on the Group's weekday) × missed sessions**, rounded to the nearest CHF 0.05. Example: CHF 100, Friday Group, January 2027 (five Fridays), 1 January closed → CHF 20.00 off, charge CHF 80.00. With 4 occurrences and 1 missed → 25 % off.
- **FR-005**: Each month charge MUST keep, alongside the amount charged, the **full monthly price**, the **number of missed sessions** and the **discount**, so the amount can be explained later.
- **FR-006**: The Bexio invoice and the invoice email MUST show the charged (discounted) total. When there is a discount, the invoice MUST have **two lines**: the full monthly fee, and a negative "holiday discount" line naming the no-class date(s) and "n of N sessions". Without a discount, the invoice keeps its current single line.
- **FR-006a**: If every session of the Membership's Group in month M is on a no-class day, the system MUST NOT create a charge or an invoice for M, and MUST NOT treat M as unpaid on the next 1st.
- **FR-007**: With no no-class day affecting a Membership in month M, the charge MUST be exactly the monthly price, so all current behaviour is unchanged for those members.
- **FR-008**: The 20th reminder, the Admin unpaid list, payment matching and the "unpaid on the 1st → 10 % fee + cancellation" rule MUST keep working and MUST use the charged (discounted) amount.
- **FR-009**: Creating the monthly charges MUST stay safe to retry: running the job twice for the same month gives the same charges and discounts, never two.
- **FR-010**: Once month M has been charged (from the 1st of M, Europe/Zurich), no-class days dated in M or earlier MUST be locked: they cannot be added, edited or removed, enforced by the database, and the screen MUST say corrections are made by hand in Bexio. A change to the list MUST NEVER alter a charge or invoice already created, and there is no automatic carry-over to a later month.
- **FR-011**: The discount MUST apply from the **January 2027** monthly charge onward (so 1 and 2 January 2027 are covered). Charges for December 2026 and earlier are never recalculated.
- **FR-012**: Admins MUST be able to see, per month charge, full price, missed sessions, discount and charged amount; a member MUST see the same for their own membership only, where the website already shows them their charges.
- **FR-013**: Kids semester invoices, Kids closures and camps MUST NOT change.

### Key Entities *(include if feature involves data)*

- **Adult no-class day**: a day or date range when the academy gives no adult class. Date(s), reason, note, who created it and when. It applies to all adult Groups; no per-Group or per-place scope.
- **Month charge** (exists): the amount a Membership owes for a month. Gains: full monthly price, missed sessions and discount.
- **Membership / Group** (exist, unchanged): the Membership's monthly price and its Group's weekday decide which no-class days count.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On 1 January 2027, 100 % of adult members whose class falls on a recorded no-class day receive an invoice reduced by exactly the agreed amount, and 100 % of the others receive the full price, with zero invoices edited by hand.
- **SC-002**: The Admin can record a no-class day in under one minute, from either website.
- **SC-003**: For any month charge, the Admin can explain the amount (full price, sessions, discount) without opening Bexio or a spreadsheet.
- **SC-004**: No duplicate charges or duplicate invoices are created when the monthly job or the collection run is retried.
- **SC-005**: Reminders, unpaid list and the 10 % rule produce the same results as before for members without a discount.

## Assumptions

- Only **adult monthly memberships with a Group** are in scope; Kids, camps and private lessons are not.
- A no-class day is a **whole day**; partial-day closures are out of scope.
- The discount is rounded to the nearest **CHF 0.05** (Swiss invoicing practice); the charge is the monthly price minus that rounded discount.
- The discount is computed **when the month charge is created on the 1st**; the invoice simply carries that amount.
- The monthly price stored on the Membership stays the reference; this feature does not change prices.
- The Group's weekday on the day the charge is created decides which sessions count.
- The 10 % late fee is computed on the amount actually charged.
- Members are informed through the invoice itself; no extra email is added.
- Session cancellation, booking blocks, calendar views and Recovery rules from issue #22/#15 are out of scope.
- The database change is a new forward migration after the last one on `main` (`0031` on `origin/main` today; the brief mentions `0032`, which does not exist in any branch — to be checked with `supabase migration list` in the plan). Applying it to production and deploying the changed Edge Function each need the person's explicit yes, ideally before 31 December 2026.
- Any new Admin screen goes in both websites, which share the Admin today.

## Discrepancies found

| # | Source A | Source B | Status |
|---|---|---|---|
| D1 | Issue #22: closures cancel sessions, show in calendars | No session engine exists (#15 open) | Out of scope here: only the list of days and the invoice discount. |
| D2 | Issue #22: "Financial adjustment calculations" deferred | This feature | This feature is that deferred financial slice, for adults only. |
| D3 | `011-adult-memberships` FR-013: closures keep the Group assignment; money belongs to pricing | This feature | Consistent: Group assignment unchanged; only the charge amount changes. |
| D4 | Brief: next migration after `0032` | `origin/main` ended at `0031` on 2026-12-08 morning; later that day `0032_f118_kids_write_privileges` was merged | Renumbered to `0033_f117_membership_holiday_discount` (2026-12-08). Check `supabase migration list` before applying. |
