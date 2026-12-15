# Implementation Plan: AGC Clothing Orders (pay on arrival)

**Branch**: `sdd/017-clothing-orders` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `specs/features/017-clothing-orders/spec.md`

## Summary

A Clothing page on the new website shows the AGC collection, prices and size chart. While the admin has an ordering round open, signed-in clients order packs and single pieces for themselves and their children; nothing is charged. The admin closes the round, copies the exact quantities for the supplier, and when the clothing arrives presses one button: each client gets **one** Bexio invoice (QR) for everything they ordered in that round, by email and under My Payments. Bexio reconciliation marks it paid; the admin marks pick-up. The billing path copies the camp/Kids one with a new subject `clothing_bill_id`. Approved by the owner on 2026-12-15 (plan and tasks), target: pull request ready on 2026-12-16 at 11:00.

## Technical Context

**Language/Version**: JavaScript (JSX) on Node 22; TypeScript on Deno for Edge Functions (existing convention); SQL (Postgres 15, Supabase).
**Primary Dependencies**: React 18, Vite 7, Tailwind 3, Radix, React Router 6, `@supabase/supabase-js`; Edge Functions reuse `_shared/billing` (Bexio adapter, financial service, reconciliation, mailer).
**Storage**: Supabase Postgres; new tables in `0038_f017_clothing_orders.sql` ([data-model.md](./data-model.md)). Two static images in `public/clothing/`.
**Testing**: Vitest (`npm test`), Deno tests, `tests/sql/0038_f017_clothing_orders.test.sql`.
**Target Platform**: Vercel (web), Supabase (DB, Edge Functions, scheduled `bexio-reconcile`).
**Project Type**: web application (React SPA + Supabase backend).
**Performance Goals**: a family order in under 3 minutes on a phone (SC-001); catalogue in one call.
**Constraints**: no Stripe/TWINT; money `numeric(10,2)`; prices computed in the database; CAG Padel Academy GmbH on invoices; five languages; no new secrets; each migration and deploy needs the owner's explicit yes.
**Scale/Scope**: about 30–80 orders per round, a few rounds a year.

## Constitution Check

| Principle | Status | How |
|---|---|---|
| I. Understand before modifying | Pass | Read: camp and Kids billing (`0031`, `financial-service.ts`, `reconciliation-service.ts`, `bexio-reconcile`, `billing-invoice-document`), `children` (`0014`), new-web routes, Payments and Admin pages. |
| II. SDD | Pass | Spec clarified with the owner; plan and tasks approved by the owner in chat 2026-12-15. |
| III. Incremental | Pass | New tables; existing billing tables only gain a nullable column and extended checks; no existing flow changes. |
| IV. Security-first | Pass | RLS on all new tables (owner or Admin read, no direct writes); writes via `SECURITY DEFINER` RPCs checking `auth.uid()`/`is_admin()`; `clothing-admin` with `verify_jwt` + `auth.getUser(token)` + role; browser amounts ignored. |
| V. Data integrity | Pass | `0038`, forward-only; `numeric(10,2)`; CHECKs for cut/slot/garment/status; unique (round, client) bill; unique API reference. |
| VI. Documentation | Pass | Mermaid state diagram; assumptions in spec. |
| VII. Simplicity | Pass | No stock, no shipping, no extra emails beyond the invoice email; catalogue as seeded data. |
| Stack | Pass | No new framework; PDF/QR stay in Bexio/Edge Functions. |

**RLS / Edge Function verification checklist**:
- [ ] Client A cannot read or change client B's orders, lines, bills or clothing invoices (SQL test as two users).
- [ ] `authenticated` cannot insert/update/delete clothing tables directly.
- [ ] `clothing_save_order` refuses: closed round, another client's order, a child of another parent, unknown size/garment for the cut, wrong pack shape; ignores any price sent.
- [ ] Non-admin cannot call admin RPCs; `clothing-admin` → 401 without token, 403 for non-admins.
- [ ] Two `mark_arrived` calls → one bill and one invoice per client.
- [ ] `clothing_mark_bill_paid` / `prepare_bills` / `mark_invoice_issued` not executable by `authenticated`/`anon`.

## Project Structure

### Documentation
```text
specs/features/017-clothing-orders/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md
├── contracts/backend.md, contracts/ui.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code
```text
supabase/migrations/0038_f017_clothing_orders.sql
tests/sql/0038_f017_clothing_orders.test.sql
supabase/functions/
├── clothing-admin/index.ts, handler.ts (+ index.test.ts)     # new: mark_arrived
├── _shared/clothing/clothing-copy.ts (+ test)                # email texts, 5 languages
├── _shared/clothing/invoice-notifier.ts (+ test)             # issue + email once
├── _shared/billing/clothing-mapper.ts (+ test)               # bill → invoice input
├── _shared/billing/financial-service.ts                      # + issueInvoiceForClothingBill
├── _shared/billing/reconciliation-service.ts                 # + clothing_bill_id branch, retry hook
├── bexio-reconcile/index.ts                                  # wire paid + retry
└── billing-invoice-document/index.ts                         # + clothing_bill_id
src/lib/clothing.js (+ clothing.test.js)                      # RPC calls, price preview, summary text, states
src/components/clothing/ClothingOrderBuilder.jsx, ClothingOrderCard.jsx
src/components/admin/ClothingAdminPanel.jsx
src/pages/new-frontend/NewClothingPage.jsx (+ route, nav, footer), NewPaymentsPage.jsx, NewAdminPage.jsx, NewInvoiceDialog.jsx, uiStrings.js
src/lib/billing.js                                             # invoice preview for clothing_bill_id
public/clothing/collection.png, size-chart.png
```

**Structure Decision**: same single web project; components shared by the page and the Admin panel live in `src/components/clothing/`.

## Delivery order

| Step | What | Visible to customers? |
|---|---|---|
| 1 | `0038` + SQL tests (US1/US2 data) | no |
| 2 | Page + order builder + my orders (US1) | yes after merge, page says "closed" until a round opens |
| 3 | Admin panel: rounds, orders, summary, prices, on-behalf orders (US2) | Admin only |
| 4 | Billing: bills, invoice, email, `clothing-admin`, reconciliation, payments list (US2/US3) | only when the admin presses "arrived" |
| 5 | Pick-up (US3), translations, gate, PR | — |

## Production steps that will need an explicit yes

1. Apply `0038_f017_clothing_orders.sql` (new tables and functions; billing tables gain a nullable column; undo = compensating migration). Needed before the preview works, since the preview uses the production database.
2. Deploy `clothing-admin` (new) and redeploy `bexio-reconcile`, `billing-invoice-document`. Effect: invoices go out only when the admin presses "Clothing arrived".

## Complexity Tracking

| Item | Why needed | Simpler alternative rejected because |
|---|---|---|
| `clothing_bills` table separate from orders | one invoice per client per round across several orders | invoicing per order contradicts the 2026-12-15 clarification |
| Line items table | a pack has four garments with their own sizes | jsonb would need the same validation without constraints |
