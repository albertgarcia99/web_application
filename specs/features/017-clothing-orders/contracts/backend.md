# Backend contract: AGC Clothing Orders (017)

Database functions are listed in [data-model.md](../data-model.md#database-functions). This file fixes the shapes that the browser and the Edge Functions rely on.

## `clothing_catalog()` → jsonb

```json
{
  "open_round": { "id": "uuid", "name": "December 2026" } ,
  "prices": { "adult": { "pack": 129, "top": 19, "hoodie": 42, "bottom_long": 42, "bottom_short": 42 },
              "child": { "pack": 109, "top": 17, "hoodie": 39, "bottom_long": 39, "bottom_short": 29 } },
  "options": [ { "cut": "women", "slot": "top", "garment": "tanktop", "sizes": ["S","M","L","XL","2XL"] } ]
}
```
`open_round` is `null` when no round is open.

## `clothing_save_order(p_order_id uuid default null, p_lines jsonb, p_client_id uuid default null)` → jsonb

`p_lines`: array of
```json
{ "kind": "pack", "cut": "boys", "child_id": "uuid|null",
  "items": [ { "slot": "top", "garment": "tshirt", "size": "8 J." }, … ] }
```
- `p_order_id` null → new order in the open round; else replaces the lines of that order.
- `p_client_id` only for admins (order on behalf); clients always act for `auth.uid()`.
- Errors (`RAISE EXCEPTION` with these codes in the message): `not_signed_in`, `round_closed`, `not_allowed`, `order_not_editable`, `invalid_line`, `invalid_size`, `child_not_yours`, `no_email`, `empty_order`.
- Returns `{ "order_id": "uuid", "total": 238.00, "lines": [...] }`; totals computed from `clothing_prices`, never from the browser.

## `clothing_my_orders()` → jsonb array

Each: `{ id, round_name, created_at, status, state, total, lines: [{ kind, cut, recipient_name, unit_price, items: [{slot, garment, size}] }], bill: { id, total, document_nr, invoiced_at, paid_at, picked_up_at } | null, editable }`.
`state` ∈ `ordered`, `cancelled`, `invoiced`, `paid`, `picked_up`. `editable` true only while the order's round is open and the order is `ordered`.

## Admin RPCs

- `clothing_admin_orders(p_round_id)` → array like `clothing_my_orders` plus `client: { id, name, email }`.
- `clothing_admin_summary(p_round_id)` → `[{ cut, garment, size, quantity }]` ordered by cut, slot, garment, size position.
- `clothing_admin_open_round(p_name)` → round; error `round_already_open`.
- `clothing_admin_close_round(p_round_id)` → round.
- `clothing_admin_set_price(p_age_group, p_item, p_amount)` → prices.
- `clothing_admin_mark_picked_up(p_bill_id, p_confirm_unpaid boolean default false)` → bill; error `not_paid` when unpaid and not confirmed.
- `clothing_admin_rounds()` → all rounds with counts (orders, clients, bills, paid, picked up).

## Edge Function `clothing-admin`

- `POST /functions/v1/clothing-admin`, `Authorization: Bearer <admin session>`; `verify_jwt` on; in-function `auth.getUser(token)` + `profiles.role = 'admin'`. 401 without/invalid token, 403 for non-admins.
- Body `{ "action": "mark_arrived", "round_id": "uuid" }`. Refused (409 `round_open`) while the round is open.
- Steps: `clothing_prepare_bills(round_id)` → for each bill without invoice: `issueInvoiceForClothingBill` → `clothing_mark_invoice_issued` → email with PDF once.
- Response: `{ "bills": [ { "bill_id", "client_name", "total", "document_nr", "issued": true, "emailed": true, "pending": false } ] }`. Bexio unavailable → `pending: true` and a pending `clothing_invoice_issue` operation retried by `bexio-reconcile`. Calling again only finishes what is missing.

## Billing

- API reference `agc:clothing-bill:<bill id>`; idempotency key `clothing-bill:<bill id>:invoice:v1`; operation kind `clothing_invoice_issue`; events `clothing.invoice.issued`, `clothing.payment.reconciled`.
- Invoice title "AGC Kleidung – <round name>"; one position per order line: "<Pack | garment> <cut> – <recipient>: <garment size, …>" with `unit_price`; legal entity CAG Padel Academy GmbH as on other invoices.
- `bexio-reconcile`: documents with `clothing_bill_id` → update status; on `paid` → `clothing_mark_bill_paid(document_id)`. Pending `clothing_invoice_issue` operations → `retryClothingOperation(bill_id)`.
- `billing-invoice-document`: accepts `clothing_bill_id` (owner of the bill or admin).

## Edge Function `clothing-order-email` (migration 0039)

`POST { order_id }` with the caller's JWT. Allowed for the order's client or an active admin (403 otherwise). Reads `clothing_order_for_email(p_order_id)` (service role only): the order JSON plus `language`, `client_email`, `client_first_name`, `client_name`. Kind: `cancelled` (once per order), else `placed` for the first sent email and `updated` afterwards. No email when the order is invoiced (`not_open`) or the client has no email (`no_email`). Logs to `notifications_log.clothing_order_id`. The website calls it after `clothing_save_order` / `clothing_cancel_order`; errors are only logged in the browser console.

## Email

Subject (de) "Deine AGC Kleidung ist da – Rechnung {nr}", in es/de/fr/it/en; body: items arrived, total, pay with the attached QR invoice, pick up at the academy after payment. Sent once per bill (`notifications_log.clothing_bill_id`).
