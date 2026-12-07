# Feature Specification: Group management, first part (F1.08)

**Feature Branch**: `sdd/014-group-management`

**Created**: 2026-12-07

**Status**: Draft

**Input**: GitHub issue #13 — F1.08 Gestión de grupos, first part, for January 2027. Product owner decisions of 2026-12-07: the Admin creates, edits and deactivates Groups from the Admin panel; adult and kids Groups are shown apart; each Group has a location (only Villmergen for now); the name shows day, time range and location; kids Groups store a minimum and maximum age; maximum places are 4 for adults, 6 for kids, and 8 for the 4–6 years group; the academy's current Groups are listed below.

> **Forward spec (delta).** The `groups` record and its Admin-only access already exist from F1.09 ([`011-adult-memberships`](../011-adult-memberships/spec.md), migration `0024`). Membership lifecycle stays F1.09. Automatic enrolment from a purchase stays [`012-membership-auto-enrollment`](../012-membership-auto-enrollment/spec.md). Kids semester enrolment by parents is feature `013-kids-semester-memberships` (other branch); this spec only provides the kids Groups it chooses from. Clubs (F1.07), Coaches (F1.06), Levels (F1.05) and Session generation (F1.10) are out of scope.

## Context

On 2026-12-07 production has **0 Groups**, and the web has no screen to create one. An Admin opening "Assign group" on a Membership sees an empty list. Without a Group a Membership is never invoiced (F1.09, feature 012), so the January 2027 invoices depend on this feature.

Issue #13 asks for much more: Club, Coach, level compatibility, categories, fixed participant lists and recurrence feeding the Session engine. Those depend on features that do not exist yet (F1.05, F1.06, F1.07, F1.10). This first part gives the Admin what January needs and leaves room for the rest.

## Clarifications

### Session 2026-12-07

- Q: How are Groups named? → A: Day, time range and location, e.g. "Lunes 18:00–19:30 Villmergen". Groups that share day and time are told apart by a short label: the age range for kids ("4–6 años"), or a letter ("11+ A", "11+ B").
- Q: Adults and kids together? → A: Shown apart in the Admin panel. A kids profile area is feature 013's job.
- Q: Where are the classes? → A: Villmergen (canton Aargau) for now. More locations may come.
- Q: Maximum places? → A: Adults 4. Kids 6, except the 4–6 years group, which admits 8.
- Q: Kids ages? → A: Stored on the Group (minimum and maximum), not only in the name, so a parent is shown only Groups that fit the child's age. Children of 11 and over form one band, "11+"; levels are handled by the coaches in training, not here.
- Q: The Thursday 9:00–10:30 adult group? → A: Left out for now (they pay cash).
- Q: Deactivating a Group that still has live Memberships? → A: Option A. Refused until they are moved to another Group or ended (FR-008).
- Q: How is the initial list created? → A: Option A. Loaded by the system with this feature's database change, after the product owner's yes for that change (FR-010).
- Q: Who may read active kids Groups? → A: Option A. Any visitor of the web, like the timetable already on the Kids page; never the children in them (FR-011).
- Q: Kids on Monday, Tuesday, Thursday and Friday? → A: Not running yet. For January there is one 60-minute (16:00–17:00) and one 90-minute (16:00–17:30) Group each day, open and without ages, so that parents can see them and the Admin can place children.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The Admin creates and edits Groups (Priority: P1)

An Admin opens a "Groups" section in the Admin panel. They create a Group by choosing adults or kids, the location, the weekday, the start and end time, the maximum places and, for kids, the age range and an optional short label. The name is built from those values. The Admin can correct any of them later.

**Why this priority**: Without Groups, no Membership can be assigned or invoiced in January.

**Independent Test**: As an Admin, create "Lunes 18:00–19:30 Villmergen" for adults with 4 places. It appears in the Groups list and in the "Assign group" choice of a Membership. Change its end time; the name follows. A non-Admin cannot open the section nor create a Group.

**Acceptance Scenarios**:

1. **Given** an Admin, **When** they create an adult Group on Monday 18:00–19:30 in Villmergen with 4 places, **Then** it is saved as active, named "Lunes 18:00–19:30 Villmergen", and offered when assigning a Group to a Membership.
2. **Given** an Admin, **When** they create a kids Group on Wednesday 14:00–15:00 for ages 4 to 6 with 8 places, **Then** it is saved as a kids Group with that age range, named "Miércoles 14:00–15:00 Villmergen 4–6 años".
3. **Given** an end time not after the start time, a maximum below 1, or a minimum age above the maximum age, **When** the Admin saves, **Then** the Group is not saved and the Admin sees which value to correct.
4. **Given** an active Group with the same type, location, weekday, times and label, **When** the Admin creates another, **Then** it is refused as a duplicate.
5. **Given** a client, coach or visitor, **When** they try to create or change a Group by any route, **Then** the change is refused.

---

### User Story 2 - Adults and kids are shown apart, with occupancy (Priority: P1)

The Groups section has two lists, Adults and Kids, ordered by weekday and start time. Each row shows the name, the places taken by live Memberships (Pending Payment, Active or Paused) and the maximum, for example "3 / 4", and whether the Group is active.

**Why this priority**: The Admin must see at a glance where there is room before assigning a client in January.

**Independent Test**: With two live Memberships in "Lunes 18:00–19:30 Villmergen", the Adults list shows "2 / 4". Kids Groups never appear in the Adults list and the other way round.

**Acceptance Scenarios**:

1. **Given** adult and kids Groups, **When** the Admin opens Groups, **Then** they appear in separate Adults and Kids lists, each ordered Monday to Sunday and by start time.
2. **Given** a Group with live Memberships, **When** the Admin views it, **Then** the places taken count live Memberships only; Cancelled and Expired ones do not count.
3. **Given** the "Assign group" choice on a Membership, **When** the Admin opens it, **Then** only active Groups are offered, each with its places taken, and a full Group is marked as full.

---

### User Story 3 - Capacity is respected (Priority: P1)

A Group cannot hold more live Memberships than its maximum. Assigning a Membership to a full Group, or creating one in it, is refused with a clear message.

**Why this priority**: Issue #13: "At maximum capacity, another participant cannot be added". Places are fixed for the whole period.

**Independent Test**: Fill a 4-place Group with 4 live Memberships. A fifth assignment is refused. Cancel one, let it expire, and the assignment succeeds.

**Acceptance Scenarios**:

1. **Given** a Group with 4 places and 4 live Memberships, **When** the Admin assigns or creates a fifth Membership in it, **Then** it is refused with "This group is full".
2. **Given** the Admin lowers the maximum below the places already taken, **When** they save, **Then** it is refused and the Admin is told how many places are taken.
3. **Given** a Group with no maximum, **When** Memberships are added, **Then** no capacity limit applies.

---

### User Story 4 - Deactivating a Group (Priority: P2)

An Admin deactivates a Group the academy no longer runs. It stops being offered for new assignments and to parents, but stays visible in the Admin lists as inactive, with its history. It can be reactivated.

**Why this priority**: Schedules change between semesters; nothing should be deleted.

**Independent Test**: Deactivate an empty Group. It is no longer offered in "Assign group", and it still appears as inactive in the Groups section. Reactivate it.

**Acceptance Scenarios**:

1. **Given** a Group without live Memberships, **When** the Admin deactivates it, **Then** it is marked inactive and no longer offered for new assignments or to parents.
2. **Given** a Group with live Memberships, **When** the Admin tries to deactivate it, **Then** it is refused, and the Admin is told how many live Memberships must first be moved to another Group or ended.
3. **Given** an inactive Group, **When** the Admin reactivates it, **Then** it is offered again.
4. **Given** any Group, **When** the Admin looks for a delete action, **Then** there is none; Groups are deactivated, never deleted.

---

### User Story 5 - The academy's current Groups are ready for January (Priority: P1)

The 23 Groups below exist and are active before January, so the Admin can start assigning members straight away.

**Why this priority**: The Admin is away 19–27 December and members must have a Group before 1 January.

**Independent Test**: After this feature is live, the Groups section lists exactly the Groups below, with these times, places and ages.

**Initial list** (all in Villmergen):

| Type | Day | Time | Label | Ages | Max |
|---|---|---|---|---|---|
| Adults | Monday, Tuesday, Wednesday, Thursday | 18:00–19:30 | | | 4 |
| Adults | Monday, Tuesday, Wednesday, Thursday | 19:30–21:00 | | | 4 |
| Adults | Friday | 08:30–10:00 | | | 4 |
| Adults | Friday | 10:00–11:00 | | | 4 |
| Kids | Wednesday | 14:00–15:00 | 4–6 años | 4–6 | 8 |
| Kids | Wednesday | 15:00–16:00 | 6–8 años | 6–8 | 6 |
| Kids | Wednesday | 15:00–16:00 | 8–10 años | 8–10 | 6 |
| Kids | Wednesday | 16:00–17:30 | 11+ A | 11 and over | 6 |
| Kids | Wednesday | 16:00–17:30 | 11+ B | 11 and over | 6 |
| Kids | Monday, Tuesday, Thursday, Friday | 16:00–17:00 | 60 min | none yet | 6 |
| Kids | Monday, Tuesday, Thursday, Friday | 16:00–17:30 | 90 min | none yet | 6 |

That is 10 adult and 13 kids Groups.

**Acceptance Scenarios**:

1. **Given** this feature is live, **When** the Admin opens Groups, **Then** the 23 Groups above are present and active.
2. **Given** the list is loaded, **When** it is loaded again, **Then** no Group is duplicated.
3. **Given** the feature goes live, **When** the database change for this feature is applied, **Then** the list is loaded by the system at the same time; the Admin does not type it.

---

### User Story 6 - Kids Groups can be read for enrolment (Priority: P2)

Feature 013 shows parents the kids Groups that fit their child's age. This feature makes active kids Groups (name, day, time, location, age range, whether full) readable for that purpose. Adult Groups and who is in each Group stay Admin-only.

**Why this priority**: Feature 013 needs it for January; this feature owns the Groups.

**Independent Test**: As any visitor of the web, signed in or not, the list of kids Groups can be read with the fields above and nothing about the children in them; adult Groups cannot be read.

**Acceptance Scenarios**:

1. **Given** an active kids Group for ages 6–8, **When** the age filter is 7, **Then** it is included; when 10, it is not.
2. **Given** a kids Group with no ages, **When** any age is used, **Then** it is included.
3. **Given** an inactive kids Group, **When** the list is read, **Then** it is not included.

### Edge Cases

- Two Groups at the same day and time with different labels (Wednesday 15:00–16:00) are both valid.
- Changing a Group's day or time keeps its Memberships; the name follows the new values. No past record is rewritten (there are no Sessions yet).
- An Admin who is also a client sees the Groups section only as Admin.
- A kids age range "11 and over" has no maximum age.
- A Membership created by a purchase (feature 012) stays without a Group until the Admin assigns one; capacity is checked at that moment.
- A Membership already in a Group stays there if its Group's maximum is reached by others later.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Only an Admin can create, edit, deactivate or reactivate a Group. The server enforces it.
- **FR-002**: A Group has a type (Adults or Kids), a location, a weekday, a start and end time (end after start), an optional maximum places (1 or more), an optional short label, and, for Kids, an optional minimum and maximum age (minimum ≤ maximum; either may be empty).
- **FR-003**: The location is chosen from a list of locations. The list starts with Villmergen; adding a location does not need a change to Groups.
- **FR-004**: The Group name is built as "<weekday in Spanish> <start>–<end> <location>" plus the label when there is one, and follows any change of those values.
- **FR-005**: Two active Groups with the same type, location, weekday, start, end and label are not allowed.
- **FR-006**: The Groups section shows Adults and Kids in separate lists, ordered by weekday (Monday first) and start time, with places taken (live Memberships) and maximum, and active/inactive status.
- **FR-007**: A Membership cannot be created in, or assigned to, a Group whose live Memberships already equal its maximum. The maximum cannot be lowered below the places taken.
- **FR-008**: Groups are never deleted. A Group with live Memberships cannot be deactivated until they are moved or ended. Deactivated Groups are not offered for new assignments or to parents and can be reactivated.
- **FR-009**: The "Assign group" and "New membership" choices offer active Groups only, show places taken, and mark full Groups.
- **FR-010**: The 23 Groups of User Story 5 are loaded by the system together with this feature's database change, are active before 1 January 2027, and are never duplicated.
- **FR-011**: Active kids Groups can be read by any visitor of the web, signed in or not, with name, weekday, times, location, age range and whether full, and filtered by a child's age, for feature 013. Adult Groups and Group members are not exposed this way.
- **FR-012**: Existing F1.09 rules stay: a Membership's Group must be active when it is created; Memberships, invoices and the 1st-of-month run do not change.

### Key Entities

- **Group**: a recurring weekly training slot. Type (Adults/Kids), location, weekday, start and end time, maximum places, label, age range (Kids), active flag. Already exists; this feature adds type, location, label and ages.
- **Location**: a place where the academy trains. Name. Starts with Villmergen.
- **Membership** (F1.09, unchanged): its live states count as places taken in its Group.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Before 19 December 2026, the Admin sees the academy's 23 Groups and can assign a Group to every current member's Membership.
- **SC-002**: Creating or correcting a Group takes the Admin under one minute.
- **SC-003**: No Group ever holds more live Memberships than its maximum.
- **SC-004**: A non-Admin cannot create, change or deactivate a Group (0 successful attempts in tests).
- **SC-005**: Feature 013 can show a parent only the kids Groups that fit the child's age, with no adult Group and no child's data exposed.

## Assumptions

- Weekdays are shown in Spanish in names, as the product owner wrote them; the rest of the Admin panel stays in English as today.
- Times are local Swiss time.
- Capacity counts live adult or kids Memberships only. Trial classes, single lessons and camps do not count.
- Coaches, Clubs, Levels, fixed participant lists beyond Memberships, and Session generation stay for later parts of F1.08 and for F1.05, F1.06, F1.07 and F1.10.
- Kids semester Memberships (feature 013) count toward kids Group capacity in the same way once they exist.
