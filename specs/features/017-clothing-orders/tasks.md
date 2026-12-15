# Tasks: AGC Clothing Orders (pay on arrival)

**Input**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)
**Approved**: by the owner in chat, 2026-12-15 (plan and tasks).
**Tests**: included (constitution: RLS and Edge Function checks are mandatory).

## Phase 1: Setup

- [X] T001 Copy the collection image and size chart into `public/clothing/collection.png` and `public/clothing/size-chart.png`

## Phase 2: Foundational (blocks all stories)

- [X] T002 Write `supabase/migrations/0038_f017_clothing_orders.sql`: tables `clothing_options`, `clothing_prices`, `clothing_rounds`, `clothing_orders`, `clothing_order_lines`, `clothing_line_items`, `clothing_bills`; seeds (options from research R5, prices R4); RLS; billing spine columns, checks, owner read policy; all functions of data-model.md with grants
- [X] T003 Write `tests/sql/0038_f017_clothing_orders.test.sql`: seeds, one open round, client vs. other client, child ownership, size validation, price snapshot, round closed, bills unique, paid/picked-up rules, grants
- [X] T004 [P] Write `src/lib/clothing.js`: catalogue helpers (cuts for me/child, slots, garment choices), price preview, derived state labels, supplier summary text, RPC wrappers; tests in `src/lib/clothing.test.js`

## Phase 3: User Story 1 — order without paying (P1) 🎯 MVP

**Goal**: page + order builder + my orders. **Independent test**: quickstart 1–4.

- [X] T005 [US1] Build `src/components/clothing/ClothingOrderBuilder.jsx` (lines, for whom, cut, garment, size, live total, save via `clothing_save_order`; reusable by Admin with a client id)
- [X] T006 [P] [US1] Build `src/components/clothing/ClothingOrderCard.jsx` (order lines, total, state, change/cancel, view invoice)
- [X] T007 [US1] Build `src/pages/new-frontend/NewClothingPage.jsx` (collection, prices, pack contents, size chart, notice, round state, builder, my orders); route `clothing` in `src/App.jsx`; nav + footer links in `NewLayout.jsx`/`newContent.js`
- [X] T008 [US1] Add all texts to `src/pages/new-frontend/uiStrings.js` (ES/DE/FR/IT)

## Phase 4: User Story 2 — admin rounds, orders, arrival (P1)

**Goal**: Admin tab and invoicing on arrival. **Independent test**: quickstart 2, 5–7.

- [X] T009 [US2] Build `src/components/admin/ClothingAdminPanel.jsx` (rounds open/close, orders table + filter, on-behalf order, edit/cancel, summary + copy for supplier, prices, arrival button + result, bills with picked-up); tab in `NewAdminPage.jsx`
- [X] T010 [P] [US2] Write `supabase/functions/_shared/billing/clothing-mapper.ts` (+ test): bill + lines → invoice input (title, positions, totals)
- [X] T011 [US2] Add `issueInvoiceForClothingBill` to `supabase/functions/_shared/billing/financial-service.ts` (+ `financial-service.clothing.test.ts`), with repo methods in the PostgREST repo
- [X] T012 [P] [US2] Write `supabase/functions/_shared/clothing/clothing-copy.ts` (+ test): invoice email, 5 languages
- [X] T013 [US2] Write `supabase/functions/_shared/clothing/invoice-notifier.ts` (+ test): issue, mark issued, email with PDF once
- [X] T014 [US2] Write `supabase/functions/clothing-admin/` (`index.ts`, `handler.ts`, `index.test.ts`): auth, `mark_arrived`
- [X] T015 [US2] Add `clothing_bill_id` branch and `retryClothingOperation` to `reconciliation-service.ts` (+ test) and wire `bexio-reconcile/index.ts`

## Phase 5: User Story 3 — pay and pick up (P2)

**Goal**: client sees and pays the invoice; paid → ready; pick-up. **Independent test**: quickstart 8–10.

- [X] T016 [US3] Accept `clothing_bill_id` in `supabase/functions/billing-invoice-document/index.ts` (owner or admin) and in `src/lib/billing.js` / `NewInvoiceDialog.jsx`
- [X] T017 [US3] List clothing bills in `src/pages/new-frontend/NewPaymentsPage.jsx` with invoice preview
- [X] T018 [US3] Picked-up action with unpaid warning in `ClothingAdminPanel.jsx`

## Phase 6: Polish

- [X] T019 Run `npm run lint`, `npm test`, `npm run build`, `deno test` in `supabase/functions/`; fix findings
- [X] T020 Build the site locally and check the page, builder and Admin tab render without console errors (data calls fail without the migration; check layout and closed state)
- [X] T021 Push branch, open the pull request with the production steps and quickstart scenarios

## Phase 7: Order confirmation email (2026-12-16, FR-020)

- [X] T022 Write `supabase/migrations/0039_f017_clothing_order_email.sql` (`notifications_log.clothing_order_id`, exactly-one check, `clothing_order_for_email`) and `tests/sql/0039_f017_clothing_order_email.test.sql`
- [X] T023 [P] Write `supabase/functions/_shared/clothing/order-email.ts` (placed / updated / cancelled texts in 5 languages)
- [X] T024 Write `supabase/functions/clothing-order-email/` (`index.ts`, `handler.ts`, `index.test.ts`): owner or admin, kind, once-only cancel, log
- [X] T025 Call the function after save and cancel in `src/lib/clothing.js` (+ tests in `src/lib/clothing.test.js`)
- [X] T026 Gate (lint, vitest, build, deno test) and pull request with migration 0039 and the deploy as production steps

## Dependencies

T002 → everything that calls the database. T004 → T005–T009. T010–T013 → T014. T011 → T015. US1 and US2 UI can go in parallel after T004. US3 after T011.

## Implementation strategy

One commit per user story phase. Production steps (migration `0038`, deploys) only after the owner's explicit yes, after the PR exists.

## Implementation notes (2026-12-15)

- T010–T013 live together in `supabase/functions/_shared/billing/clothing-billing.ts` (mapper, issue with idempotency key `clothing-bill:<id>:invoice:v1`, "arrived" email with the PDF sent once, PostgREST repo) and `supabase/functions/_shared/clothing/clothing-copy.ts` (texts in 5 languages), with tests in `clothing-billing.test.ts`. `financial-service.ts` only gained the `clothing_bill_id` fields on its row types.
- T019: `npm run lint` crashes locally only inside the old untracked `.claude/worktrees/` copy; `eslint . --ignore-pattern ".claude/**"` is clean. CI does not have that folder.
- T020: with a fake Supabase the page shows the header and the collection photo and reports that the data could not load, as expected without migration 0038.
