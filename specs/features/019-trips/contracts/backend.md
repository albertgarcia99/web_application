# Contract: backend (019)

Errors are raised as `P0001` with the code as message, as in clothing. Every function sets `search_path = ''`.

## Public RPCs (`anon`, `authenticated`)

| RPC | Returns |
|---|---|
| `trips_public()` | published, non-private, not finished trips: dates, times, clubs, price, places left, number missing, decision and closing dates, public label |
| `trip_public(p_key text)` | one trip by slug, or a private one by `share_token` |
| `trip_travel_links_public()` | visible links by category and position |
| `trip_request_dates(p_request jsonb)` | `true`; errors `invalid_request`, `too_many_requests`. A filled-in `website` trap field returns `true` and saves nothing |

None returns names, phones or registration identifiers.

## Client RPCs (`authenticated`)

**`trip_register(p_key, p_submission_key, p_participants jsonb, p_companions jsonb, p_language, p_terms_version)`** → the registration as JSON.

1. Active profile with complete billing details, checked in the database with the same fields as `isBillingProfileComplete`.
2. A known `submission_key` returns the existing registration.
3. Locks the trip row. Checks: published, not cancelled, closing date not over, and decision date not over if unconfirmed.
4. Validates every participant. A `child_id` must belong to the caller; its name and birth date come from the database.
5. Checks places for the whole registration.
6. Saves price and accepted conditions. The price never comes from the browser.
7. If the minimum is reached, sets `confirmed_at` and queues `confirmed` for every active registration.
8. Queues the messages and wakes `trip-run`.

Errors: `profile_incomplete`, `profile_inactive`, `trip_unavailable`, `trip_closed`, `not_enough_places` (with the number left), `no_participants`, `invalid_participant`, `level_required`, `responsible_adult_required`, `already_registered`, `child_not_owned`, `phone_required`, `terms_required`, `unauthenticated`. The number of places left is in the error's `details`.

**`trip_withdraw(p_registration_id)`**: owner only, before confirmation or while `withdraw_until` is open. Errors: `not_found`, `trip_confirmed`, `already_cancelled`.

**`trips_mine()`**: own registrations with trip, people, invoice, due date and state.

## Admin RPCs (`is_admin()` checked first; otherwise `forbidden`)

| RPC | Notes |
|---|---|
| `trip_admin_list()`, `trip_admin_detail(p_trip_id)` | detail: people, health information, payments, refunds, message errors, agreed phone numbers, proposed club |
| `trip_admin_save(p_trip jsonb, p_confirm_change)` | create or edit; raises `change_needs_confirmation` first (`details`: `important` or `times`); also `invalid_trip`, `slug_taken`, `condition_locked` |
| `trip_admin_delete(p_trip_id)` | only without registrations: `has_registrations` |
| `trip_admin_publish(p_trip_id, p_published)` | refuses without both clubs and emergency contact: `club_required`, `emergency_contact_required`, `decision_date_past` |
| `trip_admin_confirm(p_trip_id)` | with fewer than the minimum |
| `trip_admin_cancel(p_trip_id)` | the reason is always the academy |
| `trip_admin_retry(p_trip_id)` | tries failed invoices and emails again |
| `trip_admin_set_club(p_trip_id, p_club)` | only after registration closes |
| `trip_admin_replace_participant(p_participant_id, p_person jsonb)` | same checks as registering |
| `trip_admin_cancel_participant(p_participant_id)` | medical certificate seen; no file is stored |
| `trip_admin_weather_refund(p_trip_id, p_minutes, p_key uuid)` | R-08; the same key refunds once; `invalid_minutes` |
| `trip_admin_refund_done(p_refund_id)` | |
| `trip_admin_requests()`, `trip_admin_answer_request(p_id, p_accept, p_trip_id)` | accepting needs a private trip |
| `trip_admin_links()`, `trip_admin_save_link(p_link jsonb)`, `trip_admin_delete_link(p_id)` | |

## Worker RPCs (`service_role` only)

`trips_apply_deadlines()`, `trip_claim_work(p_limit)`, `trip_finish_work(...)` (outcome `done`, `settled`, `manual` or `retry`), `trip_record_document(...)`, `trip_invoice_replaced(...)`, `trip_record_received(...)`, `trips_queue_whatsapp_lists()`, `trip_claim_messages(p_limit)`, `trip_message_data(...)`, `trip_finish_message(...)`. The migration `0046` is the exact reference for their arguments.

`invoice_error = 'partly_paid'` means that the academy must settle the invoice by hand; no fee is charged meanwhile. Any other value is retried.

## Edge Function `trip-run` (new, deployed with `--no-verify-jwt`)

`POST`, header `x-scheduler-secret`; 401 without it. No user input. Steps, each repeatable:

1. **Deadlines**: cancel unconfirmed trips whose decision date is over; queue the 7-day warning and the club proposal.
2. **Invoices to cancel**: ask Bexio what was received. Nothing received: cancel the invoice. Something received: record the refund.
3. **Invoices to issue**: active registrations of confirmed trips without an invoice.
4. **Reminder fees**: due date + 3 days, still unpaid in Bexio, no fee yet, trip and registration not cancelled.
5. **WhatsApp list**: when all active registrations of a confirmed trip have an invoice.
6. **Messages**: send with `sendTransactionalEmail`; retry later on failure, at most 8 times.

Without Bexio, steps 1 and 6 still run. Logs contain identifiers, never names, phones or health information.

## Changed Edge Functions

- `bexio-reconcile`: documents with `trip_registration_id` update their status. A payment that arrives for a cancelled registration creates a refund. An invoice cancelled in Bexio by hand is recorded as a discrepancy.
- `billing-invoice-document`: accepts `trip_document_id`, the id of a trip invoice or fee document, like `kids_document_id`. Only the owner or an admin.

## Schedule

pg_cron `trip-run`, every 15 minutes, same secret and pattern as `0040`.
