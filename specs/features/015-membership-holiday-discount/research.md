# Research: Holiday discount on the monthly adult membership invoice

**Feature**: [spec.md](./spec.md) · **Date**: 2026-12-08

All facts below were read on `origin/main` (commit at branch cut) unless marked otherwise.

## R1. Where the month amount is decided

- **Decision**: Compute the discount in Postgres, inside the functions that insert `membership_charge_intents` rows of kind `month`: `create_membership_charges(date)` (1st-of-month job, last defined in `0028`) and `ensure_started_month_charge(uuid, date)` (first month after a purchase, `0028`). Both call one new helper, `membership_month_quote(uuid, date)`.
- **Rationale**: The charge intent is the single source of the amount. `membership-collection-run` copies `amount` into `membership_period_intents` (`membership-store.ts` `listChargeSources` → `insertPeriodDrafts`), and Bexio, the email, the 20th reminder, the unpaid digest and the 10 % fee all read that amount. Changing it at the source keeps FR-008 true with no change in those paths.
- **Alternatives rejected**: Discount in the Edge Function when copying (two sources of truth; the 10 % fee in SQL would use the undiscounted amount). A separate negative charge intent (breaks `UNIQUE (membership_id, period_key)` and `amount > 0`; the collection run would issue a second invoice).

## R2. Calculation

- **Decision**: `sessions_in_month` = dates of month M whose weekday = `groups.weekday` (0 = Sunday … 6 = Saturday, same as Postgres `extract(dow)`). `missed` = those dates covered by any `adult_no_class_days` range (overlaps counted once by construction: we count dates, not rows). `discount = round(price × missed ÷ sessions × 20) ÷ 20`; if `missed = sessions`, `discount = price` (no rounding drift) and no charge is created. `amount = price − discount`.
- **Rationale**: Clarify answers Q1, Q2, Q5 and the CHF 0.05 assumption. Example CHF 100, January 2027, Friday Group: 5 Fridays, 1 missed → 20.00 → charge 80.00. CHF 95, 4 Mondays, 1 missed → 23.75 → 23.75 (already a multiple of 0.05). CHF 110, 5 Fridays, 1 missed → 22.00.
- **Cut-over**: months before `2027-01-01` return `missed = 0` (FR-011), written as a constant in the helper.

## R3. Lock rule (FR-010)

- **Decision**: A `BEFORE INSERT OR UPDATE OR DELETE` trigger on `adult_no_class_days` rejects any row whose `starts_on` (NEW for insert/update, OLD for update/delete) is before the first day of the **next** month in Europe/Zurich. Error code `P0001`, message `month_already_invoiced`.
- **Rationale**: Charges for month M are created at about 00:05 Zurich on the 1st of M (`membership-charges` cron at 23:05 UTC). From that moment, days in M or earlier must not change. Using "start of next month" also blocks additions in the current month after the 1st, matching the clarify answer. A range that starts in a locked month is locked as a whole; the Admin adds a new range for the open month instead.
- **Seed rows** are inserted before the trigger is created, so the migration does not trip it.

## R4. Where the list lives and who writes it

- **Decision**: New table `public.adult_no_class_days`, Admin-only RLS (`is_admin()`) for select/insert/update/delete. The Admin screen writes it directly with the anon client and the Admin's session (same pattern as `src/lib/groups.js`), no Edge Function.
- **Rationale**: Clarify Q3 (own list, separate from Kids). Direct table access with RLS + trigger is enough and avoids a new function to deploy. `kids_semester_closures` is tied to a semester and has school-holiday reasons that do not close adult classes; it is only a pattern (columns `starts_on`, `ends_on`, reason CHECK, `note`).
- **Members** do not read this table; they see the dates that affected them through `membership_charge_intents.missed_dates` (existing owner-read policy).

## R5. Aargau public holidays 2027 (Bezirk Bremgarten)

- **Source**: "Merkblatt Gesetzliche Feiertage im Kanton Aargau", Departement Volkswirtschaft und Inneres, linked from ag.ch › Arbeitszeit und Feiertage (page published 12.11.2026). Bremgarten column.
- **Official in Bremgarten**: Neujahr, Karfreitag, Auffahrt, Fronleichnam, Bundesfeiertag, Mariä Himmelfahrt, Allerheiligen, Weihnachten, Stephanstag.
- **Not official in Bremgarten**: Berchtoldstag, Ostermontag, Pfingstmontag, Mariä Empfängnis.
- **Seeded 2027 days** (Easter Sunday 28.03.2027; product owner decision 2026-12-08: only the major holidays, classes run on local Catholic holidays): Fri 01.01 Neujahr, Sat 02.01 Berchtoldstag*, Fri 26.03 Karfreitag, Mon 29.03 Ostermontag*, Thu 06.05 Auffahrt, Mon 17.05 Pfingstmontag*, Sun 01.08 Bundesfeiertag, Fri 24.12 Heiligabend*, Sat 25.12 Weihnachten, Sun 26.12 Stephanstag, Fri 31.12 Silvester* (* = reason "academy holiday": not official in Bezirk Bremgarten). Not seeded: Thu 27.05 Fronleichnam, Sun 15.08 Mariä Himmelfahrt, Mon 01.11 Allerheiligen, Wed 08.12 Mariä Empfängnis.
- **Effect with the seeded Groups** (Mon–Thu evenings, Fri mornings): January → Friday 1 of 5; March → Friday 1 of 4 (26.03), Monday 1 of 5 (29.03); May → Thursday 1 of 4 (06.05), Monday 1 of 5 (17.05); December → Friday 2 of 5 (24.12, 31.12). *(Live Groups may differ; checked in quickstart against production data.)*

## R6. Invoice layout

- **Decision**: `membershipPeriodToInvoiceInput` emits two lines when the period intent is a `month` with `discount_amount > 0`: `{text: <label>, unitPrice: full_amount}` and `{text: "Holiday discount: 01.01.2027 (1 of 5 sessions)", unitPrice: −discount_amount}`. Otherwise the current single line. The title stays `<label> — <period_key>`.
- **Rationale**: Clarify Q5. Kids invoices already send negative lines to Bexio (`kids-mapper.ts`: sibling discount, adjustments), so Bexio accepts them. Invoice text is in English like the existing membership and Kids lines.
- **Data path**: `createMembershipInvoiceRepo().getIntent` embeds `membership_charge_intents(full_amount, discount_amount, sessions_in_month, missed_sessions, missed_dates)` through the existing FK `charge_intent_id`. Rows without these values (older charges, cancel fees) behave as today.
- **Email**: `invoiceEmailHtml` shows only the total, which equals the discounted amount. No change.

## R7. Which Edge Functions change

- `_shared/billing/membership-mapper.ts` and `_shared/billing/financial-service.ts` (membership repo) are bundled only by `membership-collection-run` (`serve.ts`). That is the only deploy, with `--no-verify-jwt` as today.
- `billing-invoice-document` reads `membership_period_intents` for PDFs only; unchanged.

## R8. Migration number

- `origin/main` ends at `0031_f118_kids_billing.sql`. No `0032` exists in any local or remote branch, nor in the shared notes. The brief said "after 0032".
- **Decision**: Name the file `0032_f117_membership_holiday_discount.sql` (issue #22 = F1.17). Before applying, run `supabase migration list`; if production already has a `0032`, renumber to the next free number in the same PR before applying.
- The Supabase CLI is **not installed** on this computer today (neither in PATH nor via `npx`). Installing it is a step of the apply task, with the person's permission.

## R9. Group change mid-month, paused, cancelled

- The quote reads the Membership's **current** `group_id` when the charge is created (Assumption in spec). Who is charged is unchanged (`create_membership_charges` conditions are kept verbatim).

## R10. Testing

- **SQL** (`tests/sql/0032_….test.sql`): static checks (RLS, policies, trigger, grants) + behaviour checks in a rolled-back transaction: quote for a Friday Group in January 2027 = 5 sessions, 1 missed, 20 % off; Monday Group = full price; whole month closed → no row; December 2026 → no discount; lock trigger rejects a current-month row; non-Admin cannot insert.
- **Deno**: `membership-mapper.test.ts` (one line vs two lines, negative unit price, text with dates), `financial-service.membership.test.ts` (repo embed mapped into the intent row).
- **Vitest**: `src/lib/adultNoClassDays.test.js` (list/save/delete with mocked client, `isMonthLocked`, `discountPreview` mirroring R2, error mapping for `month_already_invoiced`), `membershipCollection.test.js` (breakdown label).
