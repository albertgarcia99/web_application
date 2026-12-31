# Research: Bookable Trips (019)

Confirmed from source unless marked as an assumption. Read: migrations `0014`, `0022`, `0031`, `0037`–`0044`; `_shared/billing/*`; `bexio-reconcile`, `billing-invoice-document`, `camp-*`, `clothing-*`, `kids-collection-run`, `activity-reminders`; the pages under `src/pages/new-frontend/`.

## R-01 Writes go through database functions

- **Decision**: The browser calls `SECURITY DEFINER` RPCs that check `auth.uid()` or `is_admin()`, as clothing does (`0038`). Tables have no direct write access.
- **Rationale**: Capacity, minimum and duplicates must be decided in one transaction with a lock on the trip row (FR-012, FR-013, FR-016).
- **Alternatives**: One Edge Function per action, as in camps. Rejected: more deploys and no gain, because the rules live in SQL either way.

## R-02 One background worker, `trip-run`

- **Decision**: One new Edge Function issues and cancels invoices and sends emails. It is called by pg_cron every 15 minutes and also right after a change, by a database function that uses `net.http_post` with the existing `bexio_scheduler_secret`.
- **Rationale**: The eighth registration triggers up to eight or more Bexio invoices. The person registering must not wait for that, and a Bexio failure must not lose the registration. The scheduled run repeats whatever is missing.
- **Alternatives**: Issue invoices inside the registration request, as in camps. Rejected: one camp registration issues one invoice; one trip registration can issue many.
- > **Assumption:** `net.http_post` called inside a function owned by `postgres` behaves as in the cron jobs. If not, the only effect is a wait of up to 15 minutes. Checked in the SQL test.

## R-03 Emails are queued with the change that causes them

- **Decision**: Table `trip_messages` with a unique `dedupe_key`. The RPC that changes the state also inserts the messages, in the same transaction. The worker takes them with a short lease, sends, and marks them sent.
- **Rationale**: FR-023 asks for one email even after retries. `client_email_deliveries` (`0040`) needs a client profile as recipient, but some messages go to the academy or to a person without an account.
- **Limit**: If the email provider accepts a message and the worker stops before recording it, that message could go out twice. The same limit exists today.

## R-04 Invoices without duplicates

- **Decision**: New billing subject `trip_registration_id` on `billing_documents` and `billing_events`. API reference `agc:trip-registration:<id>:v<n>`. The worker takes a lease on the registration, looks the reference up in Bexio, and creates the invoice only if it is missing.
- **Rationale**: This is the existing camp and clothing pattern. The lease is needed because the scheduled run and the immediate run can overlap.
- **No use of `billing_operations`**: `trip-run` retries by itself. A pending operation would make `bexio-reconcile` a second issuer of the same invoice.

## R-05 Due date

- **Decision**: `min(issue date + 30 days, arrival − 7 days)`, never before the issue date. It is sent as `isValidTo` and stored on the registration.
- **Rationale**: FR-018. `InvoiceInput.isValidTo` already accepts any date. The closing date is at least 8 days before arrival (FR-003), so there is always at least one day to pay when Bexio works.

## R-06 Reminder fee

- **Decision**: A separate CHF 20 invoice (`REMINDER_FEE_CHF`), once per registration, as in Kids. It is issued **3 days after** the due date, and only after asking Bexio again whether the invoice is still unpaid.
- **Rationale**: Payments are read from Bexio every 6 hours and a transfer takes time to appear there. Without the margin, people who paid on the last day would be charged.
- > **Assumption:** the 3 days are our proposal, pointed out to the owner with the plan.

## R-07 Cancelling a participant from a registration with several people

- **Decision**: If the invoice is unpaid, it is cancelled and a new one (`v2`) is issued for the remaining people. If it is paid, it stays and a refund for that person is recorded. If it is partly paid, Bexio does not allow cancelling it (`cancelInvoice` refuses): the admin sees a notice to settle it by hand.
- **Rationale**: FR-017 asks for one valid invoice, and FR-022 for a refund of that person's price.

## R-08 Refunds

- **Decision**: Table `trip_refunds`: registration, amount, reason and "done" date. The amount is based on what Bexio says was received. The money is returned by the academy outside the website (FR-021).
- **Bad weather (FR-038)**: the admin enters the minutes that could not be given; the amount is price × minutes lost ÷ total minutes, per person, rounded to CHF 0.05.

## R-09 Important changes

- **Decision**: Changing dates or using a club that was not announced opens a 10-day period in which each client may withdraw with a full refund. It ends on the arrival date if that is earlier. Changing the times, or choosing between the two announced clubs, does not open it; clients are told of new times.
- > **Assumption:** the 10 days are our proposal. The spec gives the right but no period.

## R-10 Private trips

- **Decision**: A private trip opens only with a random identifier in its link. Its readable address does not work and it is never listed.

## R-11 Date requests from people without an account

- **Decision**: An RPC open to visitors, with length limits, a hidden trap field, at most 3 requests per email per day and 20 per hour in total. Nothing is emailed to the visitor until the admin answers.
- **Rationale**: Otherwise the form could be used to send our emails to other people's addresses.

## R-12 Texts and languages

- **Decision**: Fixed texts (what is included, journey, weather, companions) are in the code in five languages. The trip name, clubs and practical information typed by the admin are shown as typed, as in camps.

## R-13 Academy address

- **Decision**: Academy emails go to the address that already receives Kids registrations: `KIDS_REGISTRATION_EMAIL`, or `info@agcpadel.com` if it is not set. No new secret.
- > **Assumption:** the owner reads that mailbox. The contact page shows a different address, so the owner must confirm it.

## R-14 What happens on launch

- **Decision**: The four 2027 trips are created as **drafts** and the suggested links are loaded. Merging changes the public texts, but no trip can be booked until the admin publishes it.
- **Rationale**: The legal confirmation and the agreements with the clubs must come before the first payment.
