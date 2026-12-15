# Feature Specification: AGC Clothing Orders (pay on arrival)

**Feature Branch**: `sdd/017-clothing-orders`

**Created**: 2026-12-15

**Status**: Draft

**Input**: Decision of the product owner in conversation, 2026-12-15 (no GitHub issue yet). The academy is launching its own clothing collection (black, green AGC logo; men, women and children). Today interest and sizes are collected with a Google Form (open until 30 December 2026). The owner wants the website to (1) let clients order the clothing themselves, and (2) let clients pay through the website **only when the clothing has arrived**, and always before they pick it up. Chosen approach: "Option B — full order on the website". Pack prices: **109 CHF for children, 129 CHF for adults**. Follow-up 2026-12-15: the Google Form was never sent to clients and is dropped; ordering is website-only.

> **Forward spec (delta).** Invoicing, the QR bank-transfer slip, Bexio and automatic payment matching stay as described in [`007-bexio-integration`](../007-bexio-integration/spec.md). Client identity stays as in [`009-client-management`](../009-client-management/spec.md). Children as reusable dependents of a parent come from [`010-padel-camps`](../010-padel-camps/spec.md). Admin access stays as in [`008-roles-and-permissions`](../008-roles-and-permissions/spec.md). This file states only what the clothing orders add. New pages live only in the new website (`/new`), which has been the only public website since 2026-12-09.

> **Source of the collection.** Garments, cuts and the "pack" composition come from the owner's clothing plan and the client message prepared on 2026-12-15 (outside this repository). Confirmed there: pack = T-shirt (women: T-shirt or tank top) + hoodie + long trousers (women: long trousers or leggings) + padel shorts (women: padel skirt; girls: shorts or padel skirt). Single garments can be ordered on top of a pack and are charged separately. The supplier's prices are fixed only until January 2027.

---

## Clarifications

### Session 2026-12-15

- Q: Single-garment prices? → A: The owner asked for the same margin as the pack, and single pieces must cost more than inside a pack. Proposed and stored as initial values (editable in Admin, FR-003): the pack price is split over its garments in proportion to their supplier cost (LESEL quote 0385 and WhatsApp prices of 14–15/12/2026, garment + logo), then about 12–14 % is added for buying separately and rounded. **Adults:** T-shirt or tank top 19 CHF · hoodie 42 CHF · long trousers or leggings 42 CHF · padel shorts or padel skirt 42 CHF (145 CHF bought separately vs. 129 CHF pack). **Children:** T-shirt 17 CHF · hoodie 39 CHF · long trousers 39 CHF · shorts or padel skirt 29 CHF (124 CHF separately vs. 109 CHF pack).
- Q: How does ordering open and close? → A: **In rounds, by hand.** The admin opens an ordering round; while it is open clients can order; the admin closes it and nobody can order until the admin opens the next round. Each round becomes one single order to the supplier, so the admin needs the exact quantities of that round in one place, ready to send in one email. First round: open now for about two weeks, closed on 30 December 2026; a next round perhaps at the end of January or in February. No automatic closing date.
- Q: One invoice or several? → A: **One invoice per client per round.** One order may mix packs and single pieces for the parent and for several of their children; and if the same client places several orders in the same round, everything that client ordered in that round is billed together in a single invoice when the round's clothing arrives.
- Q: Keep the Google Form on the page, or connect it to the website? → A: **Neither.** The form was never sent to clients; ordering happens only on the website, from the first round on. The Google Form is dropped. (Connecting it was discussed and rejected: answers cannot be tied reliably to an account and its children, sizes and variants cannot be checked per cut, no total is shown, and changes create duplicates.)

---

### Session 2026-12-16

- Q: Does the client get an email when they order? → A: Yes (owner decision). An automatic email confirms the order with its summary and says that nothing is paid now and that the invoice arrives by email when the clothing arrives. A change sends the updated summary; a cancellation sends a short confirmation. An order the Admin places or changes for a client emails the client too. Sent in the order language.

## User Scenarios & Testing *(mandatory)*

### User Story 1 — A client orders clothing on the website without paying (Priority: P1)

A signed-in client opens the Clothing page, sees the collection photos, the size chart and the prices, and orders one or more packs and/or single garments for themselves or for one of their children. For each item they choose the cut (men / women / children) and the size, and for the women's and girls' options the variant (T-shirt or tank top, trousers or leggings, shorts or skirt). They send the order and see a clear message: **nothing has to be paid now; when the clothing arrives the academy will send the invoice, and it must be paid before pick-up.** They can see their order and its state on their account.

**Why this priority**: Without orders there is nothing to buy from the supplier or to charge. It also replaces collecting sizes with a separate form.

**Independent Test**: Sign in as a client, order one adult pack and one children's pack with sizes, and check that the order appears on the client's account as "Ordered — nothing to pay yet", that no invoice was created, and that the admin sees it.

**Acceptance Scenarios**:

1. **Given** a round is open, **When** a signed-in client orders an adult pack in size M, **Then** the order is saved as *Ordered* with a total of 129 CHF and the client sees that nothing has to be paid yet.
2. **Given** a client with a child on their account, **When** they order a children's pack for that child in size 10/12, **Then** the line is linked to that child, the price is 109 CHF, and the child's name is shown on the order.
3. **Given** a client adds a pack and an extra hoodie, **When** they send the order, **Then** the total is the pack price plus the hoodie's single price, and the page shows the total before sending.
4. **Given** a visitor who is not signed in, **When** they open the Clothing page, **Then** they see the collection, the prices, the size chart, and an invitation to sign in or create an account to order to order on the website.
5. **Given** an order in state *Ordered* and the round still open, **When** the client changes a size or cancels the order, **Then** the change is saved; **When** the round is closed, **Then** the client can no longer change or cancel it on the website.

---

### User Story 2 — The admin manages the orders and the clothing arrives (Priority: P1)

The admin sees all orders in Admin: who ordered, what, which cut, variant and size, and each order's state. They can see the totals per garment, cut and size to place the order with the supplier. They can open and close ordering. When the clothing arrives, the admin marks orders (one by one or several at once) as *Arrived*. That sends each client the invoice by email, with the QR bank-transfer slip, through the same invoicing used for camps and memberships.

**Why this priority**: The owner must be able to buy from the supplier and to start collecting money only when the clothing is physically there.

**Independent Test**: With some orders in *Ordered*, open Admin, read the summary per garment and size, mark one order *Arrived*, and check that exactly one invoice for that client's round total is created and sent to the client's email.

**Acceptance Scenarios**:

1. **Given** several orders, **When** the admin opens the clothing orders view, **Then** they see every order with client, child (if any), lines, total and state, and a summary of quantities per garment, cut, variant and size.
2. **Given** a client with one or more orders in *Ordered* in a round (for example their own adult pack, a children's pack for their son and an extra hoodie), **When** the admin marks them *Arrived*, **Then** one single invoice for the sum of all that client's orders in that round is issued and emailed to the client, and the order moves to *Invoiced — waiting for payment*.
3. **Given** the admin marks an order *Arrived* twice (double click, retry), **Then** only one invoice exists for that client in that round.
4. **Given** a client who asks the academy in person or by message instead of ordering online, **When** the admin creates an order on that client's behalf, **Then** it behaves like any other order (states, invoice on arrival).
5. **Given** a round is open, **When** the admin closes it, **Then** clients can no longer place, change or cancel orders, and the Clothing page says that ordering is closed until the next round.
6. **Given** a closed round, **When** the admin opens the round summary, **Then** they get the exact quantities of that round per garment, cut, variant and size, ready to copy into one email to the supplier, and later rounds start with no orders.

---

### User Story 3 — The client pays on the website and picks the clothing up (Priority: P2)

When the clothing has arrived, the client receives the invoice by email and also finds it on the website under their payments, with the same invoice preview and QR slip used for other invoices. They pay by bank transfer. When the payment is matched, the order shows *Paid — ready for pick-up*. When the client collects it at the academy, the admin marks it *Picked up*.

**Why this priority**: This is where the money comes in. It depends on Stories 1 and 2.

**Independent Test**: Mark an order *Arrived*, check the invoice appears on the client's payments list, simulate a matched payment, and check that the order becomes *Paid — ready for pick-up* and that the admin can then mark it *Picked up*.

**Acceptance Scenarios**:

1. **Given** an order in *Invoiced*, **When** the client opens their payments, **Then** they see the clothing invoice with its amount and can open the invoice preview with the QR slip.
2. **Given** the invoice is fully paid and matched, **Then** the order becomes *Paid — ready for pick-up* without admin action, and the admin list shows it as ready.
3. **Given** an order not yet paid, **When** the admin tries to mark it *Picked up*, **Then** the system warns that it is not paid and asks for explicit confirmation.
4. **Given** an order in *Ordered* (clothing not arrived), **Then** no invoice exists and the client sees no amount to pay.

---

### Edge Cases

- **Price changes after ordering**: the price of each line is fixed at the moment the client sends the order. Later price changes by the admin apply only to new orders.
- **Supplier cannot deliver an item or size**: the admin can change or remove a line of an *Ordered* order before marking it *Arrived*; the client sees the updated order. Changes after the invoice is issued are handled outside this feature (cancel the invoice and issue a new one through the existing billing tools).
- **Partial arrival**: an order is invoiced as a whole. If only part arrives, the admin waits, or removes the missing lines before marking it *Arrived*.
- **Client never pays**: the order stays *Invoiced*; it shows in the admin list as unpaid. Existing invoice reminders (if any) apply; no extra automation in this feature.
- **Client cancels after arrival**: not possible on the website; the admin handles it with the existing invoice cancellation.
- **Teenager sizes**: children's cuts go up to the largest children's size on the size chart; from about 12–13 years clients choose adult sizes and the adult price applies.
- **Client without email on profile**: the invoice email uses the profile email (migration 0036 already fills it from the login email). The order cannot be sent if the profile has no email.
- **Several orders by the same client in one round**: allowed; they are billed together in one invoice (one invoice per client per round). Orders in different rounds get different invoices.

---

## Requirements *(mandatory)*

### Functional Requirements

**Catalogue and page**

- **FR-001**: The new website MUST have a Clothing page reachable from the navigation, in the five website languages, showing the collection photos, the size chart, pack and single prices, and the message that payment is due only when the clothing has arrived and before pick-up.
- **FR-002**: Orders MUST be placed only on the website (by the client, or by the admin on the client's behalf). No external form is offered or connected.
- **FR-003**: Packs MUST have one price for children (initially **109 CHF**) and one for adults (initially **129 CHF**). Each garment MUST also have a single price for extra pieces. The admin MUST be able to change these prices from Admin; prices are stored as money amounts in CHF.
- **FR-004**: The catalogue MUST describe, per cut (men, women, boys, girls), which garments and variants exist and which sizes each one offers, matching the size chart. Initial single prices are those in Clarifications 2026-12-15 (adults 19 / 42 / 42 / 42 CHF; children 17 / 39 / 39 / 29 CHF); a garment bought singly MUST cost more than its share inside a pack.

**Ordering**

- **FR-005**: Only signed-in clients MUST be able to order on the website. An order belongs to the client; each line MAY name one of the client's children.
- **FR-006**: An order MUST contain one or more lines. A pack line holds one choice of variant and size per garment of the pack. A single-garment line holds one garment, variant and size.
- **FR-007**: The order total MUST be shown before sending, and the price of each line MUST be fixed when the order is sent.
- **FR-008**: Sending an order MUST NOT create an invoice or ask for payment. The confirmation screen and the client's order view MUST say that the invoice comes when the clothing has arrived and must be paid before pick-up.
- **FR-009**: While a round is open, the client MUST be able to change sizes/variants or cancel an order in state *Ordered*. After the round closes, or once the order is *Arrived* or later, the client cannot change it.
- **FR-010**: Ordering MUST work in **rounds**. The admin opens a round by hand and closes it by hand; there is no automatic closing date. At most one round is open at a time. Clients can place orders only while a round is open, and every order belongs to the round in which it was placed. When no round is open, the Clothing page says that ordering is closed and that a next round will be announced.
- **FR-010a**: For each round, Admin MUST show the exact quantities per garment, cut, variant and size, and offer them as a text or file the admin can copy into one email to the supplier. Orders of a closed round stay visible and keep their states (arrival, invoice, payment, pick-up) independently of later rounds.

**Admin**

- **FR-011**: Only admins MUST see all orders. Admin MUST show each order with client, child, lines, total and state, filters by state, and a summary of quantities per garment, cut, variant and size.
- **FR-012**: The admin MUST be able to create an order on behalf of an existing client (for clients who ask in person or by message) and to change or remove lines of an order in state *Ordered*.
- **FR-013**: The admin MUST be able to mark the *Ordered* orders of a round as *Arrived* (all at once, or client by client). For each client, that MUST issue exactly **one invoice for everything the client ordered in that round** (all their orders and lines, for themselves and their children, packs and single pieces) and email it to the client, using the existing invoicing (Bexio, QR bank-transfer slip). Retrying MUST NOT create a second invoice.
- **FR-013a**: One order MUST be able to hold several packs and single pieces for different people (the client and any of their children).
- **FR-014**: The admin MUST be able to mark a paid order as *Picked up*. Marking an unpaid order *Picked up* MUST need an explicit confirmation.

**Payment**

- **FR-015**: The clothing invoice MUST appear on the client's payments on the website with the same preview and QR slip as other invoices.
- **FR-016**: When the invoice is fully paid and matched by the existing payment matching, the order MUST become *Paid — ready for pick-up* automatically.
- **FR-017**: No card, TWINT or online payment provider is added; payment is by bank transfer only.

**States**

- **FR-018**: An order MUST be in exactly one state: *Ordered* → *Invoiced (arrived, waiting for payment)* → *Paid (ready for pick-up)* → *Picked up*, or *Cancelled* (only from *Ordered*).

**Privacy and security**

- **FR-020**: When an order is placed, changed or cancelled (by the client or by an admin for them), the system MUST email the client: placed and changed list every line, the total, that nothing is paid now and that the invoice arrives by email when the clothing arrives; cancelled confirms the cancellation (sent once). No email once the invoice exists. Each email is logged. A failed email never undoes the order.
- **FR-019**: A client MUST see only their own orders and invoices. Children's names on orders are visible only to the parent and to admins.

### Key Entities

- **Clothing catalogue**: garments (T-shirt, tank top, hoodie, long trousers, leggings, padel shorts, padel skirt), the cuts they exist in (men, women, boys, girls), their sizes, and their single price; plus the two pack prices (children, adults) and which garments and variants each pack contains per cut.
- **Ordering round**: opened and closed by the admin (dates kept); holds the orders placed while it was open; at most one open at a time.
- **Clothing order**: client, round, created date, state, total, and lines. Linked to the one invoice of its client and round.
- **Order line**: pack or single garment, cut, chosen variants and sizes, optional child, price fixed at ordering.
- **Invoice**: the existing invoice record, one per client per round, linked to that client's orders of the round, the same way camp and Kids invoices are linked to their registrations.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A client can place a pack order with sizes in under 3 minutes on a phone.
- **SC-002**: 100 % of orders have no invoice and no amount to pay until the admin marks them *Arrived*.
- **SC-003**: Marking a round's orders *Arrived* produces exactly one invoice per client for the exact sum of that client's orders in the round, every time, including retries.
- **SC-004**: For each round, the admin can copy the exact quantities to order from the supplier (per garment, cut, variant and size) into one email from one screen, without a spreadsheet.
- **SC-005**: A paid order shows as ready for pick-up without any admin action, as soon as the payment is matched.
- **SC-006**: The Clothing page and the order flow read correctly in all five website languages.

---

## Assumptions

- Prices include whatever VAT the academy charges, as on its other invoices; this feature does not change VAT handling.
- The invoice payment terms (due date, text) are the ones the existing invoicing already uses.
- Children ordered for must already exist in the parent's children list (created from the existing Children page); the order form offers a link to add one.
- A child of 12–13 years or older who needs adult sizes is ordered as an adult line, at the adult price.
- The collection photos and the size chart images are the ones prepared on 2026-12-15 and will be added to the website as images.
- The old website (without routes) is not changed.

## Out of Scope

- Card, TWINT or any online payment provider.
- Stock management, shipping or home delivery (pick-up at the academy only).
- Any Google Form or other external order form, and importing answers from one.
- Partial invoices per line; returns and exchanges after invoicing (handled with existing invoice cancellation).
