# Contract: backend (database + `membership-collection-run`)

## 1. `adult_no_class_days` via PostgREST (Admin session)

| Operation | Request | Result |
|---|---|---|
| List | `from('adult_no_class_days').select('id,starts_on,ends_on,reason,note').order('starts_on')` | Admin: all rows. Non-Admin: `[]` (RLS). |
| Add | `insert({starts_on, ends_on, reason, note})` | Admin + open month: row. Locked month: error `month_already_invoiced`. Non-Admin: RLS error. |
| Edit | `update({...}).eq('id', id)` | Same rules; both old and new `starts_on` must be in an open month. |
| Remove | `delete().eq('id', id)` | Same rules on the old row. |

Validation errors: `ends_on < starts_on`, range > 92 days, unknown reason, note > 200 → CHECK violation (`23514`).

## 2. Charge creation (SQL, service role / cron)

- `create_membership_charges(p_on date) → integer` — unchanged signature and schedule (`membership-charges`, 23:05 UTC). New behaviour for `month` rows per [data-model.md](../data-model.md).
- `ensure_started_month_charge(p_membership_id uuid, p_on date) → boolean` — returns `false` when the quote amount is 0 (whole month closed).
- `membership_month_quote(p_membership_id uuid, p_month date)` — internal; service role only.

Postconditions for each new `month` row: `amount > 0`, `amount = full_amount − discount_amount`, `missed_sessions = cardinality(missed_dates)`.

## 3. Read model for the screens

- Admin (`MembershipCollectionsPanel`): `collection_subjects … membership_period_intents(id, period_key, claim_kind, amount, status, …, membership_charge_intents(full_amount, discount_amount, missed_sessions, sessions_in_month, missed_dates))`.
- Member (`MembershipCollectionSection` used by `PaymentsPage` and `NewPaymentsPage`, plus the inline list in `PaymentsPage`): same embed; RLS already limits rows to the member's own Memberships.

## 4. Bexio invoice (`membership-collection-run`)

`membershipPeriodToInvoiceInput(intent, contact, config, now)`:

- `claim_kind = 'month'` and `discount_amount > 0` →
  ```
  lines = [
    { text: <display_label>,                                        amount: 1, unitPrice:  full_amount },
    { text: "Holiday discount: 01.01.2027 (1 of 5 sessions)",       amount: 1, unitPrice: -discount_amount },
  ]
  ```
  Dates `dd.mm.yyyy`, comma-separated, ascending. Sum of lines = `intent.amount`.
- Any other intent → single line as today (`unitPrice = amount`).
- `apiReference`, title, validity dates, tax id unchanged.

Deploy: `supabase functions deploy membership-collection-run --no-verify-jwt`, only with the person's explicit yes.
