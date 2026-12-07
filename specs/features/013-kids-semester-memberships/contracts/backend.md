# Backend contracts — 013 Kids semester enrolment

All errors return `{ "error": "<code>", "message": "<plain English>" }`. Edge Functions run with `verify_jwt: true` and re-check the caller with `auth.getUser(token)` (constitution IV), as `camp-submit-registration` does.

## 1. Edge Function `kids-submit-registration` (parent)

`POST` with the parent's JWT.

```json
{
  "guardian": { "phone": "+41…", "address": "…", "postal_code": "…", "city": "…" },
  "emergency": { "name": "…", "phone": "+41…" },
  "terms_accepted": true,
  "children": [
    {
      "child_id": "uuid or null for a new child",
      "first_name": "…", "last_name": "…", "date_of_birth": "2016-05-04",
      "padel_experience": "…", "training_notes": "…", "medical_notes": "…",
      "photo_video_consent": true
    }
  ]
}
```

- 1–3 children; `child_id`, when given, must belong to the caller (`403 child_not_owned`).
- Inactive client → `403 client_inactive`; missing required field → `422 invalid_registration` with the field names.
- Creates/updates children, inserts the registration and its children, then emails the academy (`KIDS_REGISTRATION_EMAIL`, fallback `info@agcpadel.com`). If the email fails, the registration is still saved (`academy_emailed_at` stays null) and the response still succeeds.
- `200 { "registration_id": "uuid", "children": [{ "child_id": "uuid" }] }`

## 2. RPC `kids_quote_preview(p_semester_id uuid, p_items jsonb)` (parent)

`p_items`: `[{ "child_id", "duration_minutes": 60|90, "days_per_week": 1|2|3, "start_week": "YYYY-MM-DD" }]`

Returns per item: `estimated_sessions`, `price_per_session`, `base_amount`, `first_class_deduction`, `sibling_pct`, `sibling_amount`, `estimated_total`; plus `purchase_total`. Never writes. Shares (Club/Academy) are not returned to parents.

Errors: `semester_not_open`, `start_week_not_available`, `child_not_owned`, `child_already_enrolled`.

## 3. RPC `kids_purchase(p_registration_id uuid, p_semester_id uuid, p_items jsonb)` (parent)

Same items. Locks the parent's enrolments for that semester, recomputes the quote (never trusts amounts from the browser), inserts one `kids_enrolments` row per item in `waiting_group` with one shared `purchase_id`, writes `purchased` events. Returns the enrolments with their estimates. Same errors as §2, plus `registration_not_owned`.

## 4. RPC `kids_set_continuation(p_enrolment_id uuid, p_continues boolean)` (parent)

Only for own enrolments; refused after the next semester is `open` and the child already has an enrolment there. Writes `not_continuing` / `continuing`.

## 5. Edge Function `kids-admin` (Admin only, `profiles.role = 'admin'`)

| `action` | Body | Effect |
|---|---|---|
| `semester_save` | semester fields | create/update; status change audited |
| `closure_save` / `closure_delete` | closure fields | only changes future quotes; invoiced enrolments unchanged (FR-004) |
| `group_save` | name, weekday, start, end, capacity, active | creates/edits a group with `program = 'kids'`; duration must be 60 or 90 min |
| `assign` | `enrolment_id`, `group_ids[]` | count = days per week, different weekdays, matching duration, active groups; final quote; status `waiting_payment`; issue the invoice (§6); email the parent groups, days and invoice PDF |
| `reassign` | `enrolment_id`, `group_ids[]`, `reason` | after invoice: changes groups only, audited, no price change |
| `adjust` | `enrolment_id`, `amount`, `reason` | before invoice only; keeps computed amount (FR-010) |
| `cancel` | `enrolment_id`, `reason` | `waiting_group`, or `waiting_payment` whose invoice is already cancelled in Bexio |
| `retry_invoice` | `enrolment_id` | re-runs §6 |

Non-admin → `403 forbidden`.

## 6. Billing

- `issueInvoiceForKidsEnrolment(deps, enrolmentId)` in `_shared/billing/financial-service.ts`, idempotency key `kids-enrolment:<id>:invoice:v1`, API reference `agc:kids-enrolment:<id>`, operation kind `kids_invoice_issue`, retry like camps.
- `kids-mapper.ts`: title `Kids Academy <semester> — <child>`; lines: `<n> sessions × CHF <rate> (<duration> min, <days> day(s)/week, from <start_week>)`, then negative lines `First class free`, `Sibling discount <pct> %`, `Adjustment: <reason>` when not zero. Total must equal `kids_enrolments.total_amount` to the cent.
- `reconciliation-service.ts`: documents with `kids_enrolment_id` → when fully `paid`, call `activate_kids_enrolment` once and log `kids.payment.reconciled`; partial, cancelled or credited documents never activate. Pending `kids_invoice_issue` operations are retried in the existing retry loop.

## 7. Emails (all through `mailer.ts`)

| When | To | Content |
|---|---|---|
| Registration submitted | academy | parent, emergency contact, every child incl. medical notes and consent |
| Days assigned + invoice | parent | child, semester, group(s), weekdays and times, start week, sessions, total, invoice PDF attached |
| (none at purchase) | | the parent sees the confirmation on screen and in the profile |
