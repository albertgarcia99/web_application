# Data Model: AGC Clothing Orders (017)

Migration: `supabase/migrations/0038_f017_clothing_orders.sql` (additive only). Assertions: `tests/sql/0038_f017_clothing_orders.test.sql`.

## Tables

### `clothing_options` (catalogue, seeded)
| Column | Type | Rules |
|---|---|---|
| cut | text | CHECK in (`men`,`women`,`boys`,`girls`) |
| slot | text | CHECK in (`top`,`hoodie`,`bottom_long`,`bottom_short`) |
| garment | text | CHECK in (`tshirt`,`tanktop`,`hoodie`,`trousers`,`leggings`,`shorts`,`skirt`) |
| sizes | text[] | not empty, in size-chart order |
| position | int | display order |
PK (`cut`,`slot`,`garment`). Seed: see [research.md](./research.md) R5. Readable by everyone (anon + authenticated); written only by migrations.

### `clothing_prices`
| Column | Type | Rules |
|---|---|---|
| age_group | text | `adult` or `child` |
| item | text | `pack`,`top`,`hoodie`,`bottom_long`,`bottom_short` |
| amount | numeric(10,2) | > 0 |
| updated_at | timestamptz | |
PK (`age_group`,`item`). Seed adult 129/19/42/42/42, child 109/17/39/39/29. Read by everyone; updated only via `clothing_admin_set_price`.

### `clothing_rounds`
| Column | Type | Rules |
|---|---|---|
| id | uuid PK | |
| name | text | e.g. "December 2026" |
| opened_at | timestamptz | not null |
| closed_at | timestamptz | null while open |
| arrived_at | timestamptz | set by `mark_arrived` |
| opened_by / closed_by | uuid → profiles | |
Partial unique index: at most one row with `closed_at IS NULL`. Read: everyone sees whether a round is open (via `clothing_catalog()`); full rows Admin only.

### `clothing_orders`
| Column | Type | Rules |
|---|---|---|
| id | uuid PK | |
| round_id | uuid → clothing_rounds | not null |
| client_id | uuid → profiles | not null |
| status | text | `ordered` or `cancelled` |
| bill_id | uuid → clothing_bills | set at arrival |
| created_by | uuid → profiles | the client or the admin |
| created_at / updated_at / cancelled_at | timestamptz | |

### `clothing_order_lines`
| Column | Type | Rules |
|---|---|---|
| id | uuid PK | |
| order_id | uuid → clothing_orders ON DELETE CASCADE | |
| kind | text | `pack` or `single` |
| cut | text | as `clothing_options.cut` |
| age_group | text | derived from cut (`men`/`women` → adult) |
| child_id | uuid → children | null = for the client; must belong to the order's client |
| recipient_name | text | snapshot (client or child full name) |
| unit_price | numeric(10,2) | copied from `clothing_prices` at save |
| position | int | |

### `clothing_line_items`
| Column | Type | Rules |
|---|---|---|
| line_id | uuid → clothing_order_lines ON DELETE CASCADE | |
| slot | text | |
| garment | text | |
| size | text | must be in `clothing_options.sizes` for (cut, slot, garment) |
PK (`line_id`,`slot`). A `pack` line has exactly one item per slot (4); a `single` line exactly one item. Checked by the save RPC.

### `clothing_bills` (one invoice per client per round)
| Column | Type | Rules |
|---|---|---|
| id | uuid PK | |
| round_id | uuid → clothing_rounds | |
| client_id | uuid → profiles | |
| total | numeric(10,2) | sum of the client's active line prices in the round |
| invoice_document_id | uuid → billing_documents | set once |
| invoiced_at / paid_at / picked_up_at | timestamptz | |
| picked_up_unpaid | boolean | true when the admin confirmed pick-up without payment |
UNIQUE (`round_id`,`client_id`).

### Billing spine (existing tables, extended)
`billing_documents.clothing_bill_id`, `billing_operations.clothing_bill_id`, `billing_events.clothing_bill_id`, `notifications_log.clothing_bill_id` (FK → `clothing_bills`). Exactly-one-subject checks extended with `clothing_bill_id`; operation kinds + `clothing_invoice_issue`. Unique index on `billing_documents.api_reference WHERE clothing_bill_id IS NOT NULL`. The owner read policy on `billing_documents` gains "bill belongs to me".

## States (shown to people)

Derived: order `cancelled` → *Cancelled*; no bill → *Ordered*; bill without `paid_at` → *Invoiced*; `paid_at` and no `picked_up_at` → *Paid, ready for pick-up*; `picked_up_at` → *Picked up*.

```mermaid
stateDiagram-v2
  [*] --> Ordered: client or admin saves (round open)
  Ordered --> Ordered: change sizes (round open; admin until arrival)
  Ordered --> Cancelled: cancel (round open; admin until arrival)
  Ordered --> Invoiced: admin marks round Arrived → bill + invoice
  Invoiced --> Paid: Bexio reports paid (reconciliation)
  Paid --> PickedUp: admin marks picked up
  Invoiced --> PickedUp: admin confirms pick-up without payment
```

## Row Level Security

- Catalogue and prices: `SELECT` for anon and authenticated; no direct writes.
- `clothing_rounds`: `SELECT` Admin only (public state through `clothing_catalog()`).
- `clothing_orders`, `clothing_order_lines`, `clothing_line_items`, `clothing_bills`: `SELECT` for the owning client (`client_id = auth.uid()`, via order for lines/items) or Admin. **No** direct `INSERT/UPDATE/DELETE` for `authenticated`; all writes through `SECURITY DEFINER` RPCs that check `auth.uid()` and `is_admin()`.
- Children names appear only in rows the parent or an admin can read.

## Database functions

| Function | Who | Does |
|---|---|---|
| `clothing_catalog()` | anyone | options, prices, `open_round {id,name}` or null |
| `clothing_save_order(p_order_id uuid, p_lines jsonb, p_client_id uuid)` | client (own, round open) / admin (any client, until arrival) | create or replace an order's lines; validates cut/slot/garment/size, child ownership, kind shape; prices from `clothing_prices`; returns order with total |
| `clothing_cancel_order(p_order_id)` | client (own, round open) / admin (until arrival) | status `cancelled` |
| `clothing_my_orders()` | client | own orders with lines, totals, derived state |
| `clothing_admin_open_round(p_name)` / `clothing_admin_close_round(p_round_id)` | admin | open (fails if one is open) / close |
| `clothing_admin_orders(p_round_id)` | admin | orders with client, lines, state |
| `clothing_admin_summary(p_round_id)` | admin | quantities per cut, garment, size |
| `clothing_admin_set_price(p_age_group, p_item, p_amount)` | admin | change a price (future orders only) |
| `clothing_prepare_bills(p_round_id)` | service role (called by `clothing-admin`) | sets `arrived_at`, creates missing bills (unique), links orders, returns bills without invoice |
| `clothing_mark_invoice_issued(p_bill_id, p_document_id)` | service role | sets `invoice_document_id` once |
| `clothing_mark_bill_paid(p_document_id)` | service role | sets `paid_at` once |
| `clothing_admin_mark_picked_up(p_bill_id, p_confirm_unpaid)` | admin | refuses unpaid unless confirmed |
