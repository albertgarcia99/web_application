# Feature Specification: Client notifications (reminders, calendar, welcome, clothing round notice)

**Feature Branch**: `sdd/018-client-notifications`

**Created**: 2026-12-16

**Status**: Implemented on `sdd/018-client-notifications` (2026-12-17, overnight). Not applied or deployed: needs the owner's explicit yes for each production step (plan.md).

**Input**: Owner decision in conversation, 2026-12-16 (no GitHub issue yet). From a list of improvements proposed by Claude, the owner chose the first four, to be ready this week:

1. Reminder email before a lesson or a camp.
2. "Add to my calendar" button.
3. Welcome email when someone creates an account.
4. Email to clients when a new clothing round opens.

> **Forward spec (delta).** Bookings stay as in [`001-lesson-booking`](../001-lesson-booking/spec.md), camps as in [`010-padel-camps`](../010-padel-camps/spec.md), clothing rounds as in [`017-clothing-orders`](../017-clothing-orders/spec.md), accounts as in [`005-auth-and-profile-completion`](../005-auth-and-profile-completion/spec.md) and [`009-client-management`](../009-client-management/spec.md). This file states only what the four notifications add. Pages change only in the new website (`/new`).

---

## Clarifications

### Session 2026-12-16 (decided by Claude with the owner's go-ahead to "do everything"; the owner reviews them in the morning)

- Q: When does the reminder go out? → A: About **24 hours before** the start. The academy checks every hour. Nothing goes out for something that starts in less than 2 hours, or for a booking made in the last 12 hours (the client has just booked).
- Q: Reminders for what? → A: **Lesson bookings with a date and time**, and **camp registrations** (the day before the camp starts; for a camp without a daily start time, 09:00 is assumed). Not for weekly group classes of adult or kids memberships: those repeat every week, and a weekly email would be too much.
- Q: Where is "Add to my calendar"? → A: On **My Payments**, on each lesson booking with a date and time and on each camp registration that has not been cancelled and has not ended. The reminder email also carries the event as a calendar file and a Google Calendar link.
- Q: Who gets the welcome email? → A: Only **new accounts**, once, on their first signed-in visit. Accounts that already exist when this goes live never get it.
- Q: Does the clothing notice go out automatically when the admin opens a round? → A: **No.** After opening, the admin sees a button **"Notify clients by email"** with the number of clients. It goes out only after the admin confirms. Each client gets it once per round.
- Q: Which language? → A: The language the client last used on the website. Before they visit again, the language of their last clothing order or kids registration, otherwise German.

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Reminder before a lesson or a camp (Priority: P1)

A client who booked a lesson with a time, or registered a child for a camp, receives an email about 24 hours before it starts. The email includes what, when and, for camps, the practical information, plus the event as a calendar file.

**Why this priority**: Fewer clients forget or come at the wrong time. No work for the academy.

**Independent Test**: Make a test booking for tomorrow, more than 12 hours in advance. When the hourly check runs inside the 24-hour window, the client receives one email. The next hour nothing more is sent.

**Acceptance Scenarios**:

1. **Given** a lesson booking for tomorrow at 10:00, made two days ago and not cancelled, **When** the hourly check runs at 10:xx today, **Then** the client receives one reminder in their language, with the date, time and lesson name, and a calendar attachment.
2. **Given** that reminder has already been sent, **When** the check runs again, **Then** nothing more is sent.
3. **Given** a cancelled booking or registration, **When** the check runs, **Then** nothing is sent.
4. **Given** a camp registration for a camp that starts tomorrow, **When** the check runs inside the 24-hour window, **Then** the parent receives a reminder with the camp name, the child, the dates, the schedule text and the practical information.
5. **Given** the email provider fails, **When** the check runs, **Then** the failure is logged and the next hourly check tries again, as long as the start is still more than 2 hours away.

---

### User Story 2 — "Add to my calendar" (Priority: P1)

On **My Payments**, a client can add an upcoming lesson booking or camp registration to the calendar on their phone or computer with one tap.

**Independent Test**: In the preview, tap "Add to my calendar" on a booking. The phone offers to add the event with the right date and time.

**Acceptance Scenarios**:

1. **Given** an upcoming lesson booking with a date and time, **When** the client taps "Add to my calendar", **Then** a calendar file downloads (or opens) with the lesson name, the start and the end in Swiss time.
2. **Given** an upcoming camp registration, **When** the client taps the button, **Then** the event covers the camp's days as all-day events, with the child's name in the title.
3. **Given** a cancelled booking, a booking without a time, or something already over, **Then** the button is not shown.
4. The button also offers "Google Calendar", which opens Google Calendar with the event filled in.

---

### User Story 3 — Welcome email (Priority: P2)

Someone who has just created an account receives one welcome email. It explains how to book, how payment works (invoice with a QR slip, by bank transfer), where to find invoices, and how to contact the academy.

**Independent Test**: Create a new account in the preview, confirm the email address and sign in. One welcome email arrives. Signing in again sends nothing.

**Acceptance Scenarios**:

1. **Given** a new account, **When** it signs in for the first time, **Then** one welcome email is sent in the website's current language.
2. **Given** an account that existed before this feature went live, **When** it signs in, **Then** no welcome email is sent.
3. **Given** sending failed, **When** the client visits again, **Then** it is tried again.

---

### User Story 4 — Clothing round notice (Priority: P2)

After opening a clothing round, the admin can email all active clients that the new round is open, with a link to the clothing page.

**Independent Test**: In Admin → Clothing with an open round, press "Notify clients by email" and confirm. Every active client with an email address receives the email once. The panel shows when it was sent.

**Acceptance Scenarios**:

1. **Given** an open round that has not been announced, **When** the admin presses "Notify clients by email", **Then** a confirmation shows how many clients will receive it, and nothing is sent before the admin confirms.
2. **Given** the admin confirms, **Then** each active client with an email address gets one email in their language, with the round name and a link to `/new/clothing`, and the panel shows "Clients notified on {date}".
3. **Given** the round was already announced, **When** the admin looks at the panel, **Then** the button is gone. A second attempt sends nothing to clients who already got it.
4. **Given** the round is closed, **Then** it cannot be announced.
5. Only an active admin can send it.

---

### Edge Cases

- A lesson booking without a date or time (`without_time`): no reminder and no calendar button.
- A client whose profile is inactive: no reminder, no welcome email and no clothing notice.
- A client without an email address: skipped.
- Daylight-saving changes: all times are Swiss local time (Europe/Zurich).
- If the hourly check is down for a while, reminders that are still more than 2 hours from the start go out on the next run. Older ones are skipped.
- If the email provider rejects a whole group of clothing notices, those clients can be notified again with the same button. Clients who already got it are not emailed twice.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST check every hour for lesson bookings (with date and time, not cancelled) and camp registrations (not cancelled) that start between 2 and 24 hours from now, were created more than 12 hours ago, and belong to an active client with an email address.
- **FR-002**: For each such item the system MUST send exactly one reminder email in the client's language, with a calendar attachment (.ics) and a Google Calendar link. If sending fails, the item MUST stay eligible for the next check.
- **FR-003**: My Payments MUST show "Add to my calendar" on upcoming, not cancelled lesson bookings with a time and on camp registrations, offering a calendar file and a Google Calendar link.
- **FR-004**: The system MUST send one welcome email to each account created after this feature goes live, on its first signed-in visit, and never to accounts that existed before.
- **FR-005**: The Admin clothing panel MUST offer "Notify clients by email" for an open round that has not been announced. It sends only after a confirmation that shows the number of recipients. Each active client with an email address receives the notice at most once per round, and the round records when it was announced.
- **FR-006**: The website MUST remember each signed-in client's current website language, and the emails MUST use it, with fallbacks as in the Clarifications.
- **FR-007**: Every email MUST be in EN, ES, DE, FR or IT. It is signed by AGC Padel Academy and links to `https://agcpadelacademy.com/new/...`.
- **FR-008**: Nothing in this feature creates invoices, charges or changes bookings.

### Key Entities

- **Client email delivery**: one row per (kind, item, client) — reminder, welcome or clothing notice — so that each email goes out at most once.
- **Preferred language** of a client (profile).
- **Round announcement time** (clothing round).

## Success Criteria *(mandatory)*

- **SC-001**: Every eligible lesson or camp gets exactly one reminder, sent between 2 and 24 hours before the start.
- **SC-002**: A client can add a booking to the calendar in two taps.
- **SC-003**: Accounts that already exist receive zero welcome emails, and new accounts exactly one.
- **SC-004**: The admin can tell all clients about a new clothing round in under a minute, with no duplicates.

## Assumptions

- Production has about 100 active clients, so one clothing notice is about 100 emails. Resend's batch sending handles that in one or two calls.
- There are no upcoming lesson bookings with a time today. For now reminders will mostly concern camps.
- The academy's address is not stored for lessons. The reminder does not invent one. Camps use their practical information.
