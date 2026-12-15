# Research: AGC Clothing Orders (017)

All decisions below come from the approved spec, the code read on 2026-12-15, and the owner's clothing files (collection image and size chart of 2026-12-15).

## R1 — Billing path: copy the Kids/camp pattern, new subject `clothing_bill_id`

- **Decision**: Add a fourth billing subject. `billing_documents`, `billing_operations`, `billing_events` and `notifications_log` get a nullable `clothing_bill_id`; the "exactly one subject" checks and the operation kinds are extended (same shape as `0031_f118_kids_billing.sql`). A new `issueInvoiceForClothingBill` in `_shared/billing/financial-service.ts` follows `issueInvoiceForCampRegistration` (contact sync → `findInvoiceByApiReference` → create + issue → upsert document → operation + event) with `api_reference = agc:clothing-bill:<bill id>` and idempotency key `clothing-bill:<id>:invoice:v1`.
- **Rationale**: Bexio contact sync, QR invoice, retries, reconciliation and the owner-scoped invoice preview already work for camps and Kids. Reusing them is the smallest safe change, and the API reference makes a retry find the existing Bexio invoice instead of creating a second one (SC-003).
- **Alternatives**: link documents to `clothing_orders` (rejected: one invoice covers several orders of a client in a round); reuse `bookings` (rejected: bookings are lessons; camps already avoided that).

## R2 — "One invoice per client per round" = a `clothing_bills` row

- **Decision**: A `clothing_bills` row is created per (round, client) when the admin marks the round's orders *Arrived*. `UNIQUE (round_id, client_id)`. Its total is the sum of the client's non-cancelled order lines in that round, computed in the database. Orders point to the bill; the order state shown to people is derived from order + bill.
- **Rationale**: The unique key makes a double click or a retry reuse the same bill; the database, not the browser, sums the money.
- **Alternatives**: merge orders into one at arrival (rejected: loses history of when each order was placed and who placed it).

## R3 — Rounds opened and closed by hand

- **Decision**: `clothing_rounds` with `opened_at`, `closed_at`, `arrived_at`. A partial unique index allows at most one row with `closed_at IS NULL`. Ordering RPCs check that the order's round is the open one. No scheduler.
- **Rationale**: Clarification 2026-12-15 (manual rounds, no automatic close).

## R4 — Prices: server-side, snapshotted

- **Decision**: `clothing_prices (age_group, item, amount numeric(10,2))` with items `pack`, `top`, `hoodie`, `bottom_long`, `bottom_short`. Seeded: adult 129 / 19 / 42 / 42 / 42; child 109 / 17 / 39 / 39 / 29. The order RPC reads the price and stores `unit_price` on each line. The browser only shows a preview with the same rule (`src/lib/clothing.js`) and its amounts are ignored.
- **Rationale**: FR-003, FR-007, edge case "price changes after ordering"; constitution V (money as `numeric`).

## R5 — Catalogue: seeded table, read publicly

- **Decision**: `clothing_options (cut, slot, garment, sizes text[], position)` seeded from the size chart:

| Cut | top | hoodie | bottom_long | bottom_short |
|---|---|---|---|---|
| men | tshirt S–3XL | hoodie XS–4XL | trousers S–2XL | shorts S–2XL |
| women | tshirt S–2XL · tanktop S–2XL | hoodie S–2XL | trousers S–2XL · leggings S–2XL | skirt S–2XL |
| boys | tshirt 4 / 8 / 12 / 16 J. | hoodie 3–4 … 11–12 J. + adult XS, S | trousers 6 … 16 J. | shorts 3–4 … 12–13 J. + adult S |
| girls | tshirt 4 / 8 / 12 / 16 J. | hoodie 3–4 … 11–12 J. + adult XS, S | trousers 6 … 16 J. | shorts 3–4 … 12–13 J. + adult S · skirt 6/8 … 12/14 |

  `men`/`women` use adult prices, `boys`/`girls` child prices. The adult XS/S/S sizes for children follow the size chart tip ("children from about 12 take adult XS or S for the hoodie, adult S for shorts from about 14") and keep the children's price.
- **Rationale**: Sizes and variants checked per cut by the database (spec FR-004/FR-006). Changing sizes later is a data change, not code. Admin edits prices only (spec); options change rarely and go through a migration.
- **Alternatives**: hard-code the catalogue only in JS (rejected: the server must validate).

## R6 — Arrival runs in an Edge Function, client by client

- **Decision**: New Edge Function `clothing-admin` (admin JWT, `verify_jwt` + `auth.getUser(token)` + `profiles.role = 'admin'`), action `mark_arrived { round_id }`: the RPC `clothing_prepare_bills(round_id)` creates the missing bills (idempotent) and returns them; for each bill without an invoice the function issues the invoice and sends the email with the PDF once (`notifications_log`, like Kids). Bexio being down leaves a pending `clothing_invoice_issue` operation, retried by `bexio-reconcile` (new `retryClothingOperation` hook). The response lists per client: invoiced / emailed / pending.
- **Rationale**: Bexio and email need secrets that only Edge Functions have; the camp/Kids retry path already exists.

## R7 — Paid → ready for pick-up

- **Decision**: In `reconciliation-service.ts`, a `clothing_bill_id` branch (like the Kids branch) updates the document and, when Bexio reports `paid`, calls `clothing_mark_bill_paid(p_document_id)` (service role, sets `paid_at` once). Pick-up is an admin RPC `clothing_mark_picked_up(p_bill_id, p_confirm_unpaid boolean)` that refuses an unpaid bill unless `p_confirm_unpaid` is true.

## R8 — Emails

- **Decision**: One email when the invoice is issued ("Your AGC clothing has arrived — invoice attached, please pay before pick-up"), in the client's website language (`profiles.language` if present, else German), with the Bexio PDF attached through the existing mailer. A short "Paid — ready for pick-up" email is **not** added (YAGNI; the website shows it, and the academy speaks to clients at pick-up).
- **Note**: Order confirmation by email is also not added; the website shows the order immediately. Can be added later.

## R9 — Website pieces

- **Decision**: New page `/new/clothing` (`NewClothingPage.jsx`), linked from the nav and footer. Collection image and size chart copied to `public/clothing/`. Order builder for signed-in clients; "My clothing orders" section on the same page. Clothing invoices are added to `NewPaymentsPage.jsx` and to the invoice preview (`billing-invoice-document` gains `clothing_bill_id`). Admin tab "Clothing" (`ClothingAdminPanel.jsx`) in `NewAdminPage.jsx`. Texts through `uiStrings.js` (EN → ES/DE/FR/IT).
- **Note**: the size chart image is in German. Shown as is in all languages for now; garment names and size labels in the order form are translated.

## R10 — Migration number

- **Decision**: `0038_f017_clothing_orders.sql` (latest is `0037`). No gaps filled; `0025` untouched.
