# Feature Specification: Automatic Membership enrolment from a purchase

**Feature Branch**: `sdd/012-membership-auto-enrollment`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Feature nueva (no hay issue todavía; decisión del product owner, 2026-12-06). Fase 2 de F1.09 (issue #14), que dejó la activación automática 'Phase 2'. Cuando un cliente compra una membresía de adultos en /lessons ('Book Now' en un producto del grupo Adult Memberships), la membresía F1.09 se crea sola en Pending Payment, y pasa sola a Active cuando la primera factura queda pagada (Bexio, como ya hacen los campus). Así recibe la factura mensual del día 1 (F1.09/F1.26) sin que el Admin tenga que crearla ni activarla a mano. El Admin sigue pudiendo crear, activar, pausar y cancelar a mano. Sin Stripe, sin tarjeta."

> **Forward spec (delta).** Living as-is for the lesson catalogue and its "Book Now" path stays [`001-lesson-booking`](../001-lesson-booking/spec.md). Invoicing and Bexio stay [`007-bexio-integration`](../007-bexio-integration/spec.md) (F1.03). Membership lifecycle, the 1st-of-month charge and the 10% fee stay [`011-adult-memberships`](../011-adult-memberships/spec.md) (F1.09). Monthly invoices, the reminder on the 20th and the Admin unpaid list stay [`011-membership-automatic-collection`](../011-membership-automatic-collection/spec.md) (F1.26). This file states only what Phase 2 adds: the link from a purchase to a Membership, and activation on confirmed payment.

## Context and decision

F1.09 (issue #14) made Membership creation and activation **Admin-only and manual**, and listed "automatic payment-triggered Membership activation" as deferred Phase 2. F1.09 also chose to keep the `/lessons` "Adult Memberships" products **separate** from F1.09 Memberships (its clarification Q1, Option A).

As the code stands on 2026-12-06:

- A client who presses "Book Now" on an Adult Membership product gets a reservation and a first invoice by email.
- No F1.09 Membership is created. The monthly invoice on the 1st only goes to Memberships an Admin has created **and** activated.
- A buyer whom the Admin forgets to enrol is never invoiced again.

The product owner decided on 2026-12-06 to close that gap. The purchase creates the Membership, and the confirmed payment of the first invoice activates it. This **reverses F1.09 Q1 Option A for Adult Membership products only**. Individual (non-membership) lessons are unchanged.

## Clarifications

### Session 2026-12-06

- Q: Who decides to automate? → A: Product owner, 2026-12-06: "Sí, prepáralo", after being told that today the Admin must create and activate each Membership by hand.
- Q: Which Group does a purchase-created Membership get? → A: Option B. It is created without a Group, and the Admin assigns one afterwards (FR-003).
- Q: Which month does the first invoice pay? → A: Option A. The month of purchase; monthly invoices start on the 1st after activation, and a late payment adds an invoice for the month already started (FR-008).
- Q: What happens to clients who bought before this feature? → A: Option A. The Admin gets a list of past membership purchases with a one-click "create Membership" on each (FR-012).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A purchase creates the Membership (Priority: P1)

A signed-in, active client buys an Adult Membership product on `/lessons`. The reservation and the first invoice work as today. In addition, the academy now holds a Membership for that client in **Pending Payment**, with the product's monthly price. The client does not have to do anything else.

**Why this priority**: Without the Membership, the client is never invoiced on the 1st. This is the gap the product owner wants closed.

**Independent Test**: Buy an Adult Membership product as a client. A Pending Payment Membership appears for that client, with the product's monthly price. It also appears in the Admin Memberships list and in the client's own view. Buying an individual lesson creates no Membership.

**Acceptance Scenarios**:

1. **Given** an active client with a complete profile, **When** they confirm "Book Now" on an Adult Membership product, **Then** exactly one Membership exists for that client in Pending Payment, with the monthly price shown on the product, linked to the purchase and its first invoice.
2. **Given** the same client, **When** they buy an individual (non-membership) lesson, **Then** no Membership is created.
3. **Given** a client who already has a live Membership (Pending Payment, Active or Paused) for the same Group, **When** they buy the same product again, **Then** no second Membership is created, and the Admin can see that a duplicate purchase happened.
4. **Given** that the reservation succeeds but the Membership cannot be created, **When** the client finishes the purchase, **Then** the purchase is not shown as failed, and the Admin sees that a Membership is missing for that purchase.
5. **Given** a deactivated client, **When** they try to buy, **Then** the existing refusal stays, and no Membership is created.

---

### User Story 2 - Paying the first invoice activates the Membership (Priority: P1)

When the first invoice of that purchase is fully paid, the Membership becomes **Active** without Admin action. Payment is confirmed the same way the academy already confirms camp payments, through Bexio. From then on, the client gets the monthly invoice on the 1st, the reminder on the 20th, and the 10% fee rule.

**Why this priority**: Activation is what puts the client on the 1st-of-month invoice run.

**Independent Test**: Mark the first invoice of a Pending Payment Membership as fully paid in Bexio. After the next payment check, the Membership is Active, and the audit history shows that the system activated it on confirmed payment. A partial payment leaves it in Pending Payment.

**Acceptance Scenarios**:

1. **Given** a Pending Payment Membership created by a purchase, **When** its first invoice is confirmed fully paid, **Then** the Membership becomes Active, and the audit history records the system as the actor with the reason "first invoice paid".
2. **Given** a partially paid first invoice, **When** the payment check runs, **Then** the Membership stays in Pending Payment.
3. **Given** a Membership that an Admin has already activated, cancelled or expired by hand, **When** the first invoice is later confirmed paid, **Then** its state is not changed by this rule.
4. **Given** the first invoice is cancelled or credited in Bexio, **When** the payment check runs, **Then** the Membership is not activated, and the Admin can see it.
5. **Given** the same paid invoice is seen by several payment checks, **When** they run, **Then** the Membership is activated once and has one audit entry.

---

### User Story 3 - The first month and the monthly invoices fit together (Priority: P1)

A client is charged exactly once for each month: never twice, and never skipped.

**Why this priority**: A double charge or a free month is a direct money and trust problem.

**Independent Test**: Buy on the 10th and pay on the 12th; the next 1st produces the next month's invoice. Buy on the 28th and pay on the 3rd of the next month; check that the month of the 3rd is charged exactly once, following the rule decided in FR-008.

**Acceptance Scenarios**:

1. **Given** a purchase and payment in the same month, **When** the next 1st arrives, **Then** the monthly invoice for the next month is issued, and the month of purchase is not invoiced again.
2. **Given** a payment confirmed after the 1st of the following month, **When** the Membership becomes Active, **Then** that month is handled as decided in FR-008: no double charge and no free month.

---

### User Story 4 - The Admin keeps control (Priority: P2)

The Admin can still create, activate, pause and cancel Memberships by hand, as in F1.09. The Admin sees which Memberships came from a purchase, which are waiting for payment, and which purchases have no Membership. The Admin can also set or change the Group when the purchase did not decide it.

**Why this priority**: The academy assigns classes, and manual control is the safety net while automation is new.

**Independent Test**: In the Admin Memberships list, purchase-created Memberships are marked as such, show their first invoice, and can be activated, paused or cancelled by hand. A purchase without a Membership is listed for follow-up.

**Acceptance Scenarios**:

1. **Given** a purchase-created Pending Payment Membership, **When** the Admin activates it by hand before payment arrives, **Then** it becomes Active, and the later payment does not change it.
2. **Given** a purchase-created Membership, **When** the Admin cancels it, **Then** the F1.09 cancellation rules apply unchanged.
3. **Given** a purchase whose Membership is missing or needs a Group, **When** the Admin opens Memberships, **Then** the Admin sees it in a "needs attention" list.

---

### User Story 5 - Clients who bought before this feature (Priority: P2)

Clients who bought an Adult Membership product before this feature existed have no Membership, so they will not be invoiced on the 1st unless the Admin enrols them.

**Why this priority**: The January 2027 invoices depend on every current member being Active.

**Independent Test**: With past membership purchases in the database, the Admin sees them listed, creates a Membership for one with one click, and it then appears as Pending Payment without a Group. The others stay untouched.

**Acceptance Scenarios**:

1. **Given** past Adult Membership purchases with no Membership, **When** the Admin opens Memberships, **Then** they see the list of those purchases (client, product, date, first invoice status), each with a "create Membership" action.
2. **Given** the Admin uses "create Membership" on one, **When** it completes, **Then** a Pending Payment Membership without a Group exists for that client, linked to that purchase, and the purchase leaves the list.
3. **Given** the Admin does nothing, **When** the 1st arrives, **Then** no Membership is created for those past purchases.

---

### Edge Cases

- The client buys two different Adult Membership products: one Membership per product or Group, following F1.09's rule of one live Membership per Group.
- The product's price changes after the purchase: the Membership keeps the price shown at purchase. Later price changes are done by the Admin.
- The client is deactivated between purchase and payment: payment still settles the invoice, and activation follows F1.04 and F1.09 rules for inactive clients. Assumption: no activation for an inactive client; the Admin sees it.
- The first invoice is never paid: the Membership stays in Pending Payment and is never invoiced on the 1st, because only Active Memberships are invoiced. The Admin sees it as waiting. Assumption: no automatic expiry in this slice.
- Bexio is disconnected: no activation happens until payment checks resume. Nothing is activated without a confirmed payment, except by the Admin.
- An Admin creates a Membership by hand for a client who also bought: the one-live-Membership-per-Group rule prevents duplicates. The purchase links to the existing live Membership instead of creating a new one.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Confirming "Book Now" on an Adult Membership product (the "Adult Memberships" group on `/lessons`) MUST create one Membership for the buying client in Pending Payment, linked to that purchase and its first invoice. Individual lessons MUST NOT create Memberships.
- **FR-002**: The Membership's monthly price MUST be the price of the product shown at purchase. It MUST be stored as money with two decimals, in CHF.
- **FR-003**: A purchase-created Membership MUST be created **without a Group** and wait for the Admin to assign one. It MUST appear in the Admin needs-attention list until a Group is set. Monthly invoicing and the fixed place need a Group: a Membership without a Group MUST NOT be invoiced on the 1st, and MUST NOT give a fixed place, until the Admin assigns it. Activation on payment (FR-006) still happens without a Group.
- **FR-004**: Purchase-created Memberships MUST respect F1.09 rule of one live Membership per client and Group. While a Membership has no Group yet, a second purchase of the **same product** by the same client MUST NOT create another live Membership. Repeat purchases MUST be visible to the Admin.
- **FR-005**: If the Membership cannot be created, the purchase and its first invoice MUST still succeed, the client MUST NOT see a failed purchase, and the Admin MUST see a "missing Membership" item.
- **FR-006**: When the first invoice of a purchase-created Membership is confirmed **fully** paid, through the same Bexio payment check that already confirms camp payments, the system MUST move that Membership from Pending Payment to Active, at most once.
- **FR-007**: Automatic activation MUST only act on Memberships in Pending Payment that are linked to the paid invoice. It MUST NOT change a Membership that is Active, Paused, Cancelled or Expired, or one that belongs to an inactive client.
- **FR-008**: The first ("Book Now") invoice MUST pay the **month of purchase**. Monthly invoices on the 1st MUST start with the first 1st after activation. If the Membership becomes Active after the 1st of a later month, that month MUST get its own invoice when it becomes Active, so that no month is charged twice and none is left free.
- **FR-009**: Every automatic creation and activation MUST appear in the existing Membership audit history, with the system as actor and the purchase or invoice as reason.
- **FR-010**: Admins MUST keep every F1.09 manual action: create, activate, pause, resume, cancel and expire. A manual action MUST take precedence over a later automatic activation.
- **FR-011**: The Admin Memberships view MUST show which Memberships came from a purchase and their first invoice status. It MUST also show a "needs attention" list: purchases without a Membership, Memberships without a Group if FR-003 allows that, duplicate purchases, cancelled first invoices, and paid first invoices of inactive clients.
- **FR-012**: Past Adult Membership purchases made before this feature, which have no Membership, MUST be listed for the Admin with a one-click "create Membership" action on each. The Admin decides one by one, so people who have stopped coming are not enrolled. The action creates a Pending Payment Membership without a Group, the same as a new purchase (FR-003). Nothing is created for past purchases without the Admin.
- **FR-013**: Clients MUST see their purchase-created Membership and its state in their own area, as F1.09 already allows for Memberships. Clients MUST NOT be able to activate it themselves.
- **FR-014**: No card or Stripe payment. Payment stays by bank transfer against the Bexio invoice.
- **FR-015**: Writes MUST stay server-side with least privilege. Clients still cannot create or activate Memberships directly; only the purchase flow and the payment check can, on the client's behalf.

### Key Entities

- **Adult Membership product**: a catalogue product in the "Adult Memberships" group on `/lessons`, with a name, a monthly price and a description. It already exists.
- **Purchase**: the reservation and first invoice created by "Book Now". It already exists. It now links to the Membership it created.
- **Membership**: the F1.09 Membership. It now also records its origin (manual or purchase) and the purchase that created it.
- **Needs-attention item**: a purchase or Membership the Admin must look at: missing Membership, missing Group, duplicate purchase, cancelled first invoice, or inactive client.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of Adult Membership purchases made after release have a Membership or a visible needs-attention item within one minute of purchase.
- **SC-002**: A Membership whose first invoice is fully paid is Active by the next payment check (today hourly), with no Admin action, in 100% of test cases.
- **SC-003**: No client is charged twice for the same month, and no Active member is left without a monthly invoice, across the purchase and payment timing cases in User Story 3.
- **SC-004**: The Admin no longer has to create or activate Memberships by hand for new purchases. Manual work is limited to needs-attention items.
- **SC-005**: Partial payments, cancelled invoices and inactive clients never produce an automatic activation.

## Assumptions

- "Confirmed fully paid" uses the existing Bexio payment check, the same one that confirms camp registrations. It runs hourly today.
- The first invoice keeps today's price and text. This feature does not change how the first invoice is issued or emailed.
- Pending Payment Memberships whose first invoice is never paid are not expired automatically in this slice. The Admin sees them and decides.
- Pause, the 20th cancellation rule, the 10% fee, the monthly invoices and the reminder on the 20th keep working as in F1.09 and F1.26. This feature only changes how a Membership is born and activated.
- The Terms should say that buying an Adult Membership starts a monthly Membership, invoiced on the 1st, until cancelled. The product owner checks the legal text.

## Out of scope

- Card payments, Stripe, and automatic debit (eBill Direct Debit stays F1.26's channel work).
- Changing the catalogue products or their prices.
- Automatic expiry of unpaid Pending Payment Memberships.
- Junior and child memberships (F1.27) and camps (F1.25).
