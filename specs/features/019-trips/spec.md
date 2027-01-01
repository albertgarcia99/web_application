# Feature Specification: Trips to La Ràpita (bookable training weeks)

**Feature Branch**: `sdd/019-trips`

**Created**: 2026-12-31

**Status**: Approved by the owner in chat on 2026-12-31

**Input**: Decision of the product owner in conversation, 2026-12-31 (no GitHub issue; none of the issues in `AGCPadelAcademy/web_application` covers trips). The owner wants the trips to La Ràpita (Ebro Delta, Spain) to be booked on the website: fixed weeks with limited places, plus a request for other dates for closed groups.

> **Forward spec (delta).** Invoicing, the QR bank-transfer slip, Bexio and automatic payment matching stay as in [`007-bexio-integration`](../007-bexio-integration/spec.md). Client identity stays as in [`009-client-management`](../009-client-management/spec.md). Saved children, and the closest existing pattern (dates, capacity, registration, invoice), come from [`010-padel-camps`](../010-padel-camps/spec.md). Admin access stays as in [`008-roles-and-permissions`](../008-roles-and-permissions/spec.md). This spec supersedes `FEAT-TRP-001` (trips are marketing only) for the new website. Pages live only under `/new`.

---

## Clarifications

### Session 2026-12-31 (owner decisions)

- Q: Fixed weeks or free dates? → A: **Fixed weeks**, plus a request for other dates for closed groups that the academy accepts or refuses.
- Q: "Viatges d'estany"? → A: This year's trips, meaning all of 2027.
- Q: Which weeks? → A: Spring, the second week of summer, the last week of summer, and autumn. Not Sportferien 2027, which is too close. An extra week in between was left to our advice: none in the first year. The admin can add one at any time.
- Q: Saturday to Saturday? → A: **No, too long. Tuesday to Saturday.**
- Q: Training days? → A: **Wednesday, Thursday and Friday**, 2 h in the morning and 1.5 h of match play in the afternoon (10.5 h). Tuesday is arrival, Saturday is departure.
- Q: Places? → A: **Maximum 16, minimum 8.**
- Q: Who books the hotel? → A: **Each client.** The academy sells only the training.
- Q: Can children travel alone? → A: **No.** Only with a responsible adult.
- Q: Price? → A: **CHF 490 per person**, training only. It replaces CHF 890 with hotel, the single-room supplement and the family price.
- Q: When is it paid? → A: Nothing at registration. **When 8 people are registered the trip is confirmed and the full invoice is issued.**
- Q: When is a trip without the minimum cancelled? → A: **4 weeks before the start** (not 6). The week is then free, for example for a kids camp.
- Q: Payment term? → A: 30 days, but **never later than 7 days before the trip starts**.
- Q: Cancellations? → A: **Keep the current rule** (no cancellation and no refund, except illness with a medical certificate, full amount). Added: if the academy cancels, everything paid is refunded; a participant who cannot travel may pass the place to someone else.
- Q: Family discount? → A: **Removed.**
- Q: Which club? → A: Not settled in this round; answered in the fourth round.

### Session 2026-12-31 (second round: travel help for clients)

- Q: How do clients arrange the hotel, flight and car? → A: The academy sells only the training. The website shows **links** so that clients book for themselves: hotels (Miami Mar, Juanito Platja and some cheaper ones), airlines for Zurich–Barcelona and Basel–Barcelona, and four or five car rental companies at Barcelona airport or a comparison site.
- Q: How does everyone get to La Ràpita? → A: Fly to Barcelona and back on their own, then rent a car. Each group shares one; a person travelling alone rents their own.

### Session 2026-12-31 (third round: what a client would miss)

- Q: Who books hotel, flight, car and insurance? → A: The client, always. The website makes it easy with links, now including travel insurance.
- Q: WhatsApp group? → A: Yes. Phone numbers are collected at registration. **When the trip is confirmed and the invoices go out, the owner receives one list with all the numbers together**, ready to create the group by hand.
- Q: Rain or strong wind? → A: Train on **covered courts at another club**. The club was chosen in the fourth round.
- Q: People who do not play? → A: They may come and arrange everything themselves. How to handle them was left to us: they are noted as **companions** of a participant, take no place, pay nothing and do not count towards the minimum of 8. Nobody can register only as a companion.
- Q: Schedule? → A: It starts on Wednesday morning. Training in the mornings, matches in the afternoons.
- Q: Level? → A: Each participant enters their **Playtomic level** at registration, so that groups can be made by level.

### Session 2026-12-31 (fourth round: times and clubs)

- Q: Training times? → A: **9:30–11:30** on every trip.
- Q: Match times? → A: **17:00–18:30**, and in summer **19:00–20:30** because of the heat.
- Q: Which club? → A: A small group of 8 trains at **Club Tennis i Pàdel Serramar**; a larger group trains at **Complex Esportiu Bahiamar**, which has 7 courts according to the owner.
- Q: Covered club for rain or wind? → A: **Padel Colors**, near Tortosa, because it has more courts. AG Pàdel in Amposta is no longer considered.

### Trips for 2027

| Trip | Arrival (Tue) | Training (Wed–Fri) | Departure (Sat) | Decision date (28 days before) |
|---|---|---|---|---|
| Spring | 20 April | 21–23 April | 24 April | 23 March |
| Summer 1 | 13 July | 14–16 July | 17 July | 15 June |
| Summer 2 | 3 August | 4–6 August | 7 August | 6 July |
| Autumn | 12 October | 13–15 October | 16 October | 14 September |

All four fall inside the [Villmergen school holidays](https://www.schule-villmergen.ch/_docn/517639/260526_Ferienplan_der_Schule_Villmergen.pdf) (read 2026-12-31). These are initial data entered by the admin, not fixed rules.

---

## Legal context (not legal advice)

Checked against the Swiss [Package Travel Act, SR 944.3](https://fedlex.data.admin.ch/filestore/fedlex.data.admin.ch/eli/cc/1993/3152_3152_3152/20210820/de/html/fedlex-data-admin-ch-eli-cc-1993-3152_3152_3152-20210820-de-html-9.html) (version of 20 August 2021).

- A package combines at least two of transport, accommodation and another substantial tourist service, arranged in advance, at one total price, for more than 24 hours or including a night (Art. 1). Invoicing the parts separately does not avoid the law (Art. 1 para. 2). It applies to whoever organises packages "not only occasionally" (Art. 2).
- The offer published today (hotel and training for CHF 890) looks like a package. That would bring written information and contract duties (Art. 4–6), limits on price increases (Art. 7), refund rights if the organiser changes or cancels (Art. 8–11), liability for the hotel (Art. 14–16), and a duty to secure clients' money against insolvency (Art. 18).
- With the owner's decision, the academy sells one service, the training, and each client arranges transport and hotel. **Our reading is that this is probably not a package**, as long as the academy does not sell, book, collect money for, or price the hotel or transport (FR-005).
- > **Assumption:** this reading must be confirmed by the owner's adviser **before the first payment is taken**. If the adviser disagrees, this spec returns to the owner before launch.
- As good practice in any case, the spec adopts a stated minimum and decision date, a full refund if the academy cancels, transfer of the place, and an emergency contact.

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 — The admin publishes a trip (Priority: P1)

The admin creates a trip with its dates, club, schedule, price, maximum and minimum places, decision date and practical information, and publishes it. It appears on the Trips page without any code change.

**Why this priority**: Without published trips there is nothing to book.

**Independent Test**: Create the autumn trip, publish it and see it on the Trips page; unpublish it and see it disappear.

**Acceptance Scenarios**:

1. **Given** a new trip, **When** the admin enters the start date, **Then** 16 places, a minimum of 8, CHF 490 and a decision date 28 days before are proposed and can be changed.
2. **Given** a trip without its two clubs, **When** the admin tries to publish it, **Then** it is refused with an explanation.
3. **Given** a trip with registrations, **When** the admin changes the price, **Then** existing registrations keep the price they accepted.
4. **Given** a person who is not an admin, **When** they try to create or change a trip, **Then** it is refused.
5. **Given** a new trip that starts in July, **When** the admin enters the date, **Then** training 9:30–11:30 and matches 19:00–20:30 are proposed; for April, matches are proposed at 17:00–18:30.
6. **Given** a trip whose registration has closed, **When** it has 8 participants, **Then** the small-group club is proposed; with 9, the larger-group club.

---

### User Story 2 — A visitor finds a trip and understands what is included (Priority: P1)

A visitor sees the upcoming trips with dates, training days, price, places left and state. The page says clearly that flight, hotel and car are not included, and advises **not to buy them until the trip is confirmed**.

**Why this priority**: The page published today offers a hotel at a price that no longer applies.

**Independent Test**: Open the Trips page in each of the five languages and check that no text mentions CHF 890, CHF 845, CHF 350 or an included hotel.

**Acceptance Scenarios**:

1. **Given** published trips, **When** a visitor opens the page, **Then** each shows its dates, training schedule, price, places left, minimum, decision date and one state: *Open*, *Confirmed*, *Full*, *Closed* or *Cancelled*.
2. **Given** a trip not yet confirmed, **When** a visitor reads it, **Then** they see how many registrations are missing and the advice to wait before buying flight and hotel.
3. **Given** no published trips, **When** a visitor opens the page, **Then** they see general information and the request for other dates.

---

### User Story 2b — A client plans the journey (Priority: P2)

A "How to get there" section explains the journey in order: wait for the confirmation, fly from Zurich or Basel to Barcelona, rent a car at the airport, drive to La Ràpita, and stay in one of the suggested hotels or anywhere else. Each step has links to the companies' own websites.

**Why this priority**: Without a hotel included, clients need to know how to arrange everything themselves.

**Independent Test**: Open the section in each language, follow every link, and check that it opens the right company in a new tab.

**Acceptance Scenarios**:

1. **Given** the Trips page, **When** a client opens the section, **Then** they see hotels, airlines and car rental, each with links, and a notice that they book and pay directly with those companies.
2. **Given** a hotel closes or a better one appears, **When** the admin edits the list, **Then** the page changes without a code change.
3. **Given** a trip not yet confirmed, **When** a client reads the section, **Then** the advice to wait before booking stands above the links.

---

### User Story 3 — A client registers one or more people (Priority: P1)

A signed-in client chooses a trip, adds the participants (themselves, saved children or other adults), accepts the terms and registers. Nothing is paid yet.

**Why this priority**: This is the core of the request.

**Independent Test**: Register one adult and one child on an open trip; check that two places are taken, the total is CHF 980 and no invoice exists.

**Acceptance Scenarios**:

1. **Given** an open trip with places, **When** a client registers two participants, **Then** one registration is saved with two places and a total of CHF 980, and the client receives an email saying that nothing is due yet and when the decision will be made.
2. **Given** a participant who will be under 18 on the first day, **When** no accompanying adult is named, **Then** the registration is refused.
3. **Given** one place left, **When** two clients try to take it at the same time, **Then** only one gets it.
4. **Given** three places left, **When** a client registers four participants, **Then** the whole registration is refused and the places left are shown.
5. **Given** a repeated submission, **When** it arrives, **Then** no second registration is created.
6. **Given** a participant, **When** the client registers them, **Then** a Playtomic level is required, or the answer "not on Playtomic" with beginner, intermediate or advanced.
7. **Given** a partner who does not play, **When** the client adds them as a companion, **Then** the total and the places left do not change.
8. **Given** a registration with companions only, **When** it is sent, **Then** it is refused.
9. **Given** a visitor who is not signed in, **When** they press Register, **Then** they sign in or sign up and return to the same trip.

---

### User Story 4 — The trip is confirmed and invoiced (Priority: P1)

When the eighth participant is registered, the trip becomes *Confirmed*. Every client receives an email saying that they can now book flight and hotel, with their full invoice.

**Why this priority**: It is how the academy is paid, and when clients can safely buy their travel.

**Independent Test**: Bring a trip from 7 to 8 participants; check that each registration gets exactly one invoice and one email.

**Acceptance Scenarios**:

1. **Given** 7 participants, **When** the eighth is registered, **Then** the trip is confirmed and each registration gets one invoice for its full total.
2. **Given** a trip confirmed 28 days before the start, **When** the invoice is issued, **Then** it is due 7 days before the start, not after 30 days.
3. **Given** a trip confirmed 90 days before the start, **When** the invoice is issued, **Then** it is due in 30 days.
4. **Given** a confirmed trip with places left, **When** a new client registers, **Then** their invoice is issued at once.
5. **Given** a confirmed trip, **When** a participant drops out and fewer than 8 remain, **Then** the trip stays confirmed.
6. **Given** fewer than 8 participants, **When** the admin decides to run the trip anyway, **Then** they can confirm it by hand.
7. **Given** an invoice is paid by bank transfer, **When** the payment is matched, **Then** the registration shows as paid to the client and the admin.

---

### User Story 4b — The owner gets the WhatsApp list (Priority: P2)

When a trip is confirmed and its invoices are issued, the academy receives one email with the phone numbers of everyone who agreed to join the group, one after another, ready to copy. The same list, always up to date, is in Admin with a copy button.

**Why this priority**: It saves collecting numbers one by one, and lets participants meet and share cars.

**Independent Test**: Confirm a trip where one of eight participants did not agree to the group; check that the list has seven numbers in international format.

**Acceptance Scenarios**:

1. **Given** a trip that becomes confirmed, **When** the invoices have been issued, **Then** the academy gets one email with the numbers together, followed by names and numbers.
2. **Given** a person who did not agree to join the group, **When** the list is made, **Then** their number is not in it.
3. **Given** a registration after confirmation, **When** it is saved, **Then** the academy is told the new numbers to add.
4. **Given** a minor, **When** the list is made, **Then** the responsible adult's number is used.

---

### User Story 5 — A trip that misses the minimum is cancelled (Priority: P1)

If the trip has not been confirmed by the end of the decision date, it is cancelled and everyone is told. No money has to be returned because none was charged.

**Why this priority**: Clients need certainty in time, and the owner wants the week back.

**Independent Test**: Take a trip with 5 participants past its decision date; check the cancellation, one email per client and no invoices.

**Acceptance Scenarios**:

1. **Given** 5 participants 7 days before the decision date, **When** that day arrives, **Then** the admin gets a notice with the number missing.
2. **Given** an unconfirmed trip, **When** the decision date ends, **Then** it is cancelled, each client gets one email in their language, and no invoice exists.
3. **Given** a confirmed trip, **When** the academy has to cancel it, **Then** clients are told, unpaid invoices are cancelled, and the admin sees who paid and how much must be refunded in full.

---

### User Story 6 — The admin manages participants (Priority: P2)

The admin sees who is registered, their level, contact details, minors with their accompanying adult and payment state, and can export the list.

**Why this priority**: Needed to prepare groups, courts and coaches.

**Independent Test**: Open a trip with paid and unpaid registrations, tell them apart and export the list.

**Acceptance Scenarios**:

1. **Given** a trip with registrations, **When** the admin opens it, **Then** they see participants, places taken and left, and paid or unpaid.
2. **Given** a participant who cannot travel, **When** the admin replaces them with another person who meets the conditions, **Then** the place, price and invoice stay the same.
3. **Given** a medical certificate, **When** the admin cancels a participant for that reason, **Then** the place is released and the amount to refund is that participant's full price.
4. **Given** a client, **When** they try to see another client's registration, **Then** it is refused.

---

### User Story 7 — A closed group asks for other dates (Priority: P2)

A group sends its preferred dates, number of people, level and a message. It is a request, not a booking. If the academy agrees, the admin creates a private trip and sends the group its link.

**Why this priority**: Covers groups that cannot come on the fixed weeks, without opening the calendar to everyone.

**Independent Test**: Send a request, see it in Admin, create a private trip, and check that it is not on the public page but opens with its link.

**Acceptance Scenarios**:

1. **Given** the Trips page, **When** someone sends a request with contact details, dates and group size, **Then** the admin is told and the person sees that it is not yet a booking.
2. **Given** a request, **When** the admin accepts or declines it, **Then** its state is saved and the person is told by email.
3. **Given** a private trip, **When** a group member opens its link, **Then** they can register like on any other trip.

---

### Edge Cases

- The client leaves **before** the trip is confirmed: they can withdraw on the website at no cost, because the academy has not committed either. From confirmation, the no-cancellation rule applies.
- The last participants of a trip withdraw on the decision date: the count at the end of that day in Swiss time decides.
- The client's billing details are incomplete: they are asked to complete them before registering.
- An invoice cannot be issued at once: the registration stays valid, the admin sees the problem and a retry does not create a second invoice.
- An invoice is unpaid when the trip starts: the admin sees it highlighted. The place is not removed automatically.
- The admin lowers the maximum below the people already registered: nobody is removed and the trip shows as full.
- The admin wants to change the dates, or to use a club other than the two announced, after registrations exist: clients are told, and those who do not accept can withdraw with a full refund.
- A minor turns 18 before the trip: age on the first day counts.
- An accompanying adult who does not train is a companion: no place, no charge.
- Two participants give the same phone number: it appears once in the WhatsApp list.
- Rain or strong wind: the session moves to the covered club or to another time. If the academy cannot give a session in any way, the part of the price for those hours is refunded.
- The trip is over: it no longer appears on the public page and its registrations stay in the history.

## Requirements *(mandatory)*

### Functional Requirements

#### Trips

- **FR-001**: Admins MUST be able to create, edit, publish, unpublish and cancel trips without a code change. A trip with registrations MUST NOT be deleted.
- **FR-002**: A trip MUST have a name, arrival and departure dates, training days and schedule, club for a small group, club for a larger group (it may be the same one), price per person, maximum and minimum places, decision date, registration closing date, practical information, an emergency contact and, optionally, a covered club for bad weather. It MUST NOT be published without both clubs and an emergency contact.
- **FR-003**: New trips MUST propose 16 places, a minimum of 8, CHF 490, a decision date 28 days before arrival and a closing date 14 days before arrival. All can be changed, within the limits of FR-004. The closing date MUST NOT be later than 8 days before arrival, so that every invoice can be paid on time (FR-018).
- **FR-040**: A trip with up to 8 participants uses the small-group club and one with 9 or more uses the larger-group club. The limit of 8 MUST be editable per trip. Companions do not count. The page and the registration MUST name both clubs and explain this rule before anyone registers. When registration closes, the website MUST propose the club from the number of participants, the admin confirms it, and every client is told by email. Later withdrawals do not change it automatically. A choice between the two announced clubs is not a change that gives a right to withdraw.
- **FR-041**: New trips MUST propose training 9:30–11:30 and matches 17:00–18:30, or 19:00–20:30 for trips that start from June to September. All times can be changed per trip.
- **FR-004**: After the first registration, the decision date MUST NOT be moved later and the minimum MUST NOT be raised, because clients accepted those conditions.
- **FR-005**: The academy MUST NOT sell, book, collect money for, or show a combined price with accommodation or transport. The page MAY link to hotels, airlines and car rental companies as information only (FR-030 to FR-032).

#### Public page

- **FR-006**: The Trips page MUST show published, non-private trips with the information and states of User Story 2, in the five languages of the new website.
- **FR-007**: The current texts about the included hotel, CHF 890, the single-room supplement and the family price MUST be replaced in the five languages when this feature is launched.
- **FR-008**: The page and the registration MUST state that flight, hotel and car are not included and should not be bought until the trip is confirmed.

#### Travel help

- **FR-030**: The Trips page MUST show a "How to get there" section, in the five languages, with links grouped as hotels, flights, car rental and travel insurance. Admins MUST be able to add, edit, order and hide links without a code change.
- **FR-031**: The section MUST say that these are suggestions, that the client books and pays directly with each company under its conditions, and that the academy is not a party to those bookings. The academy MUST NOT receive commission, reserve rooms, or show hotel, flight or car prices next to the training price.
- **FR-032**: The section MUST say that the client flies to Barcelona and back, that travel and cancellation insurance is recommended, that a car is needed (one per group, or one's own when travelling alone), that the drive takes about 2 hours, and that they should arrive on Tuesday and leave on Saturday.

- **FR-033**: The page MUST answer the practical questions of a client: start and end times, how groups are made by level, what to bring, what happens in bad weather, whether one can come alone, and how companions work.
- **FR-034**: The times of each session MUST be shown per trip. The first session is on Wednesday morning; training is in the morning and matches in the afternoon, or in the evening in summer.

#### Registration

- **FR-009**: Only signed-in, active clients with complete billing details MUST be able to register.
- **FR-010**: One registration MUST allow several participants: the client, their saved children and other adults. For each it MUST record name, date of birth, phone number (the responsible adult's for minors), padel level (FR-035) and health information relevant to training. Only the client who registered and admins may see it.
- **FR-035**: The level MUST be the participant's Playtomic level, from 0 to 7 with decimals. A person who is not on Playtomic MUST be able to choose beginner, intermediate or advanced instead. The admin's participant list MUST be sortable by level. The academy makes the groups; the website does not.
- **FR-036**: A registration MAY include companions who do not train, with name only. They MUST NOT take a place, count towards the minimum or be charged, and MUST come with at least one participant. If they are the responsible adult of a minor, FR-011 also applies.
- **FR-037**: The registration MUST ask separately whether each phone number may be shared in the trip's WhatsApp group. It MUST NOT be a condition for registering, and MUST say that the other members will see the number.
- **FR-011**: Every participant who is under 18 on the first day MUST have a named responsible adult, with a phone number, who stays for the whole trip.
- **FR-012**: Places MUST be counted per training participant and MUST never exceed the maximum, even with simultaneous registrations. A registration is accepted whole or not at all.
- **FR-013**: The same person MUST NOT be registered twice on the same trip, and a repeated submission MUST NOT create a second registration.
- **FR-014**: The terms MUST be accepted at registration, and the accepted version, date, price, minimum and decision date MUST be stored with it.
- **FR-015**: Before confirmation a client MUST be able to withdraw their registration at no cost. After confirmation the website MUST NOT offer cancellation and MUST direct the client to the academy.

#### Confirmation, payment and cancellation

- **FR-016**: A trip MUST be confirmed automatically when its participants reach the minimum. Admins MUST be able to confirm it earlier by hand. A confirmed trip MUST NOT return to unconfirmed.
- **FR-017**: On confirmation, each registration MUST get exactly one invoice for its full total, through the existing invoicing. Registrations made after confirmation MUST be invoiced at once.
- **FR-018**: The due date MUST be 30 days after issue or 7 days before arrival, whichever comes first.
- **FR-019**: After the due date the CHF 20 reminder fee of the terms applies, once per invoice. Payment MUST be recognised only through the existing payment matching.
- **FR-020**: A trip not confirmed by the end of its decision date (Swiss time) MUST be cancelled automatically, without creating invoices. The admin MUST be warned 7 days before.
- **FR-021**: If the academy cancels a confirmed trip, unpaid invoices MUST be cancelled and the admin MUST see the full amount to refund to each client. The refund itself is made by the academy outside the website and marked as done.
- **FR-022**: Admins MUST be able to replace a participant without changing the price or invoice, and to cancel a participant for illness with a medical certificate, with a full refund of that person's price. Medical certificates MUST NOT be stored on the website.

- **FR-038**: If bad weather prevents a session at the club of the trip, the academy moves it to the covered club or to another time, without changing the price. Clients drive there themselves. If a session cannot be given at all, the part of the price for those hours MUST be refunded.

#### Messages, admin and requests

- **FR-039**: When a trip is confirmed and its invoices have been issued, the academy MUST receive one email with all agreed phone numbers together, in international format and without repeats. Later registrations MUST produce a notice with the new numbers. Admin MUST show the current list with a copy button. The website does not create the WhatsApp group.

- **FR-023**: Clients MUST get one email, in their language, for: registration received, trip confirmed (with invoice and practical information), final club (FR-040), trip cancelled, important change, and withdrawal. A retry MUST NOT send it twice.
- **FR-024**: Clients MUST see their trips and invoices in their account.
- **FR-025**: Admins MUST be able to see and export the participants of a trip with contact details, responsible adult, level and payment state. Health information MUST NOT be in the export.
- **FR-026**: Anyone MUST be able to request other dates. A request MUST NOT reserve places or create an invoice. Admins MUST be able to see, accept and decline requests.
- **FR-027**: Admins MUST be able to mark a trip as private: not listed, reachable only with its link, and otherwise equal to other trips.
- **FR-028**: All permissions MUST be enforced on the server, not only by hiding buttons.

#### Terms

- **FR-029**: The trips section of the terms, in the five languages, MUST be updated at launch to state: training only; hotel, flight and car arranged by each participant; minimum and decision date; payment term; no cancellation or refund from confirmation except with a medical certificate; what happens in bad weather; full refund of the amounts paid if the academy cancels; transfer of the place; minors only with a responsible adult. The general sections on payment terms and refunds MUST be made consistent with it.

### Key Entities

- **Trip**: a dated training stay with its two possible clubs and the final one, schedule, price, places, minimum, decision date and state (draft, open, confirmed, cancelled, finished). It may be private.
- **Trip registration**: what one client books on one trip, with one or more participants, the accepted conditions, a total and at most one invoice.
- **Trip participant**: a person who trains and takes one place, with a level and a phone number. If a minor, linked to a responsible adult.
- **Companion**: a person who travels with a participant and does not train.
- **Travel link**: a suggested hotel, airline, car rental company or comparison site, with name, web address, group, order and visibility.
- **Date request**: a group's wish for other dates, with contact, dates, size, message and state.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An admin can publish a trip in under 5 minutes without technical help.
- **SC-002**: A client with a complete profile can register two people in under 5 minutes on a phone.
- **SC-003**: No trip ever has more participants than its maximum.
- **SC-004**: 100% of registrations on a confirmed trip have exactly one invoice, and 0 registrations on an unconfirmed trip have one.
- **SC-005**: 100% of invoices are due at least 7 days before arrival.
- **SC-006**: Every client on a trip that misses the minimum is told no later than the day after the decision date.
- **SC-007**: At launch, no page in any of the five languages offers a hotel, CHF 890, CHF 845 or CHF 350 for trips.

## Assumptions

- CHF 490 is the owner's figure. Court rental, coach travel and coach accommodation costs are not known yet, so the margin has not been checked.
- Children and adults pay the same price, as today.
- "Registered" for the minimum means a place taken, paid or not.
- The times are the owner's and must still be agreed with the clubs. The last match ends on Friday at 18:30, or 20:30 in summer.
- "Summer" for the proposed times means June to September. This is our reading; the two summer trips of 2027 are in July and August.
- The owner said "a small group of 8" and "more people". We read this as up to 8 and from 9. The club is decided when registration closes, because a confirmed trip can still grow from 8 to 16.
- Clubs, from a directory listing (padeldir.com) and not yet contacted: Serramar, Av. Mar 7, Alcanar, two outdoor courts, enough for 8 people at 4 per court; Bahiamar, seven courts according to the owner (the directory says four), of which a group of 16 needs four.
- Participants bring their own racket and shoes; balls are included.
- Covered club, chosen by the owner; details from a directory listing and not yet agreed with the club: Padel Colors, Polígon Pla de l'Estació 1, Roquetes, next to Tortosa (seven covered courts).
- The partial refund for sessions that cannot be given is our proposal and an exception to "never partial refunds". It is pointed out to the owner for approval.
- The 14-day registration closing date is our proposal. It leaves at least 7 days to pay.
- Free withdrawal before confirmation is our reading of the owner's rule. It is pointed out to the owner for approval.
- Email, client accounts, saved children, invoices and payment matching already exist and are reused.
- The owner reserves the courts and coaches outside the website.

### Initial travel links (checked 2026-12-31; recheck before launch)

| Group | Suggestion | Website |
|---|---|---|
| Hotel | Miami Mar | https://hotelmiamimar.com |
| Hotel | Juanito Platja | https://juanitoplatja.com |
| Hotel, alternative | Can Batiste | https://canbatiste.com |
| Hotel, cheaper | Hostal Agustí | https://www.hostalagusti.com |
| Flight from Zurich | SWISS, Vueling | https://www.swiss.com · https://www.vueling.com |
| Flight from Basel | easyJet, Vueling | https://www.easyjet.com · https://www.vueling.com |
| Car | Sixt, Europcar, Hertz, Avis, Enterprise | https://www.sixt.com · https://www.europcar.com · https://www.hertz.com · https://www.avis.com · https://www.enterprise.ch |
| Car comparison | billiger-mietwagen.ch | https://www.billiger-mietwagen.ch |
| Travel insurance | TCS, ERV, Allianz Travel | https://www.tcs.ch · https://www.erv.ch · https://www.allianz-travel.ch |

> **Assumption:** direct flights come from flight listing pages, not from published 2027 timetables. Hostal Agustí is suggested as the cheaper option because it is a guest house; prices for the trip dates have not been compared. Both must be checked before launch.

## Before launch (owner)

- Agree both clubs for each date and time: 2 courts at Serramar and 4 at Bahiamar. Ask until when courts can be released free of charge, because the final club is known only 14 days before arrival. In summer, confirm that the courts have lights until 20:30.
- Agree with Padel Colors on covered courts (4 for 16 people) for bad weather, with their price and notice.
- Confirm the legal reading and the new terms with an adviser.
- Check whether the academy's liability insurance covers coaching in Spain, including minors.
- Check whether anyone has already been promised a trip at the old price with hotel.

These do not change the scope of this spec, but the courts at both clubs and the legal confirmation must be settled before taking payments.

## Out of Scope

- Selling or booking hotels, flights or cars. Only links are shown.
- Children travelling without a responsible adult.
- Deposits, instalments, card payments, and family or member discounts.
- Creating the WhatsApp group automatically, or making the level groups automatically.
- A waiting list. A full trip points to the other trips and to the request for other dates.
- Automatic bank refunds.
- Turning a cancelled trip into a kids camp automatically. The admin creates the camp with the existing tool.
- Sportferien 2027.

## Baseline coverage

| ID | Effect |
|---|---|
| `FEAT-TRP-001` | Superseded on the new website: trips become bookable |
| `FEAT-LGL-001`, `FEAT-LGL-002` | Extended: updated trips terms and acceptance at registration |
| `XR-001`, `XR-005` | Preserved: CHF, bank transfer, no Stripe |
| Camps, lessons, memberships, clothing | Unchanged |
