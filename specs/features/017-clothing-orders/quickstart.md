# Quickstart: AGC Clothing Orders (017)

## Automated gate (on this computer)

1. `npm run lint`
2. `npm test` (includes `src/lib/clothing.test.js`)
3. `npm run build`
4. `deno test` in `supabase/functions/` (clothing mapper, financial service, reconciliation, `clothing-admin`)
5. After applying `0038` (with the owner's yes): `tests/sql/0038_f017_clothing_orders.test.sql` via `supabase db query --remote` (runs in a transaction and rolls back).

## Production steps (each needs an explicit yes)

1. Apply migration `0038_f017_clothing_orders.sql`.
2. Deploy `clothing-admin` (new), redeploy `bexio-reconcile` and `billing-invoice-document`.
3. Order confirmation email: apply `0039_f017_clothing_order_email.sql`, then deploy `clothing-order-email` (new). Emails start with the next order, change or cancellation.

Effect for customers: nothing is charged and no email leaves until the admin opens a round, people order, the admin closes it and presses "Clothing arrived — send invoices".

## Scenarios on the Vercel preview (owner)

1. **Page closed**: open `/new/clothing` signed out → photos, prices, size chart, "Ordering is closed".
2. **Open a round**: Admin → Clothing → "Open round" (name "Test") → the page now offers ordering; signed out shows "Sign in to order".
3. **Family order**: signed in, add an adult pack (women, tank top, leggings, skirt, sizes), a children's pack for a child (girls, skirt), and a single hoodie (men, L) → total 129 + 109 + 42 = 280 CHF → send → "Nothing to pay now"; the order shows *Ordered*.
4. **Change and second order**: change one size; place a second small order (single T-shirt) → both listed.
5. **Admin view**: orders table and summary match the two orders; "Copy for supplier" gives the list.
6. **Close**: close the round → page says closed; "Change" and "Cancel" are gone for the client.
7. **Arrival**: "Clothing arrived — send invoices" → exactly one invoice for the client (299 CHF in this example), email with PDF received; pressing again creates nothing new.
8. **Payments**: client → My Payments → clothing invoice with preview and QR.
9. **Paid** (with a real small payment or Bexio marking paid): after reconciliation the order shows *Paid, ready for pick-up*; Admin "Picked up" → *Picked up*.
10. **Unpaid pick-up**: on another unpaid bill, "Picked up" shows the warning and needs confirmation.
11. **Languages**: switch ES/DE/FR/IT on `/new/clothing` → all texts translated.
12. **Order email**: place an order → email "We received your clothing order" with lines, total and the note about the invoice; change it → "order was changed" with the new summary; cancel → short cancellation email. An order the Admin places for a client also emails the client.

Clean-up: cancel test orders before arrival, or cancel test invoices with the existing billing tools.
