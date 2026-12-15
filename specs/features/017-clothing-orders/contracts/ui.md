# UI contract: AGC Clothing Orders (017)

All texts go through `useTx()` / `uiStrings.js` (EN source, ES/DE/FR/IT). New web only (`/new`).

## `/new/clothing` — `NewClothingPage.jsx`

- Nav item and footer link "Clothing" (Ropa / Kleidung / Vêtements / Abbigliamento).
- Masthead, collection image `public/clothing/collection.png`, price block (pack adult / child, single pieces table), what a pack contains per cut, size chart image `public/clothing/size-chart.png` (opens larger).
- Notice, always visible: "Nothing to pay now. When the clothing arrives you receive the invoice; please pay it before picking the clothing up at the academy."
- Round state: open → order builder (signed in) or "Sign in or create an account to order" (link to `/new/login?next=/new/clothing`); closed → "Ordering is closed. We will announce the next round."
- **Order builder** (signed-in, round open): list of lines; "Add pack" / "Add single piece". Each line: for whom (me / each child of `children` not archived; link "Add a child" → `/new/children`), cut (men/women for me; boys/girls for a child, men/women also allowed), then per slot the garment choice (when the cut offers two) and size select. Line price and order total update live (preview only). "Send order" → `clothing_save_order`; success screen with the notice.
- **My clothing orders**: cards per order: round, date, lines, total, state badge; while `editable`: "Change" (loads builder) and "Cancel order" (confirm dialog). When invoiced: "View invoice" (opens `NewInvoiceDialog` with `clothing_bill_id`).

## `/new/payments`

Clothing bills listed with lessons and camps: title "AGC clothing – <round>", amount, state, "View invoice".

## Admin → tab "Clothing" — `src/components/admin/ClothingAdminPanel.jsx`

- Rounds: current round with Open/Close buttons (confirm dialogs); list of past rounds with counts.
- Round selector → orders table (client, for whom, lines, total, state) with state filter; "New order for a client" (client search → same builder); edit/cancel an *Ordered* order.
- Summary: quantities per cut, garment, size; "Copy for supplier" copies a plain-text list (cut → garment → size × quantity, plus totals).
- "Clothing arrived — send invoices" (only for a closed round; confirm dialog stating how many clients get an invoice) → `clothing-admin mark_arrived`; result list (issued / emailed / pending).
- Per bill: paid state; "Picked up" button (if unpaid: warning dialog, then confirm).
- Prices: small form for the 10 prices (applies to new orders only).
