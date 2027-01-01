# Quickstart: Bookable Trips (019)

## On the computer

- `npm run lint`, `npm test`, `npm run build`.
- Deno tests of `supabase/functions/`.
- `tests/sql/0045_f019_trips.test.sql` and `0046_f019_trip_billing.test.sql`: every `SELECT` returns true; the behaviour checks are rolled back.

## Production steps, each with its own yes

1. Apply `0045`. New tables only; nothing is visible to clients.
2. Apply `0046`. Until `trip-run` is deployed, its scheduled calls fail without effect.
3. Deploy `bexio-reconcile` and `billing-invoice-document`.
4. Deploy `trip-run --no-verify-jwt`. It answers 401 without the secret.
5. Merge to `main`: public page, terms and Admin.
6. Publish each trip in Admin, after the clubs and the adviser have confirmed.

## Before testing in the Vercel preview

**The preview uses the real database and the real Bexio.** Use only a trip marked *private*, named "TEST", with a minimum of 2, and your own accounts. The invoices are real until the test trip is cancelled at the end.

## Scenarios

1. **Publish (US1)**: open the April draft without an emergency contact: publishing is refused. Start in July proposes matches 19:00–20:30.
2. **Public page (US2, US2b)**: in five languages, no CHF 890, 845 or 350 and no included hotel. All links open the right company.
3. **Register (US3)**: on the test trip, one person and one companion. Total CHF 490, one place taken, no invoice, one email.
4. **Minor**: a child without a responsible adult is refused.
5. **Confirm (US4)**: register a second person from another account. The trip becomes *Confirmed*; each registration gets one invoice, due 30 days later or 7 days before arrival.
6. **WhatsApp (US4b)**: one person agrees and the other does not. The academy email and Admin show one number.
7. **Too late to withdraw**: after confirmation there is no *Withdraw* button.
8. **Participants (US6)**: sort by level, export; the file has no health information.
9. **Medical cancellation**: cancel one person of a two-person unpaid registration. A new invoice for CHF 490 replaces the old one.
10. **Cancel (US5)**: cancel the test trip. Emails arrive and the unpaid invoices are cancelled in Bexio.
11. **Other dates (US7)**: send a request, accept it with a private trip, and open the link received by email.

The automatic cancellation, the 7-day warning, the reminder fee, simultaneous registrations and a Bexio failure are covered by automated tests, because they depend on dates or faults.
