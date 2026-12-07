# Backend contracts — 013 Kids semester enrolment

All errors return `{ "error": "<code>", "message": "<plain English>" }`. Edge Functions run with `verify_jwt: true` and re-check the caller with `auth.getUser(token)` (constitution IV), as `camp-submit-registration` does.

## 1. Edge Function `kids-submit-registration` (parent)

`POST` with the parent's JWT.

```json
{
  "language": "DE",
  "guardian": {
    "name": "…", "relationship": "mother", "address": "…", "postal_code_city": "…",
    "phone": "+41…", "email": "…", "billing_address": "… or null"
  },
  "emergency": { "name": "…", "relationship": "…", "phone": "+41…" },
  "children": [
    {
      "child_id": "uuid or null for a new child",
      "first_name": "…", "last_name": "…", "date_of_birth": "2018-05-04",
      "school": "…", "experience": "none", "other_sports": "…",
      "programme": "padel_school", "preferred_weekdays": [3],
      "duration_minutes": 60, "days_per_week": 1,
      "has_medical_info": true, "medical_details": "…",
      "photo_video_consent": false
    }
  ],
  "accepted": { "correct_and_authorised": true, "conditions": true, "photo_choice": true },
  "conditions_version": "kids-2027-spring-v1",
  "signature": { "name": "…", "place": "…" }
}
```

- 1–3 children; `child_id`, when given, must belong to the caller (`403 child_not_owned`).
- Product not allowed for the programme → `422 product_not_allowed` (FR-005a). Missing field or a `false` acceptance → `422 invalid_registration` with the field names. Inactive client → `403 client_inactive`.
- Creates/updates children, inserts the registration and its children with `signed_at = now()`, builds the PDF in `language`, stores it in bucket `kids-registrations`, emails it to the academy (`KIDS_REGISTRATION_EMAIL`, fallback `info@agcpadel.com`) and to the parent. A failed email or PDF never loses the registration: the timestamps stay null and `kids-collection-run` retries.
- `200 { "registration_id": "uuid", "children": [{ "child_id": "uuid" }], "pdf_url": "signed URL" }`

## 2. RPC `kids_quote_preview(p_semester_id uuid, p_items jsonb)` (parent)

`p_items`: `[{ "child_id", "start_week": "YYYY-MM-DD" }]` — the product comes from the child's latest registration answers.

Returns per item: `programme`, `duration_minutes`, `days_per_week`, `estimated_sessions`, `price_per_session`, `base_amount`, `sibling_pct`, `sibling_amount`, `estimated_total`; plus `purchase_total`. Never writes. Shares (Club/Academy) are not returned to parents.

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
| `change_product` | `enrolment_id`, `programme`, `duration_minutes`, `days_per_week`, `reason` | must be allowed (FR-005a); before invoice the price is recomputed; after invoice only recorded (difference via `adjust` or by hand in Bexio) |
| `adjust` | `enrolment_id`, `amount`, `reason` | before invoice only; keeps computed amount (FR-010) |
| `registration_pdf` | `registration_id` | signed URL of the stored PDF |
| `cancel` | `enrolment_id`, `reason` | `waiting_group`, or `waiting_payment` whose invoice is already cancelled in Bexio |
| `retry_invoice` | `enrolment_id` | re-runs §6 |

Non-admin → `403 forbidden`.

## 6. Billing

- `issueInvoiceForKidsEnrolment(deps, enrolmentId)` in `_shared/billing/financial-service.ts`, idempotency key `kids-enrolment:<id>:invoice:v1`, API reference `agc:kids-enrolment:<id>`, operation kind `kids_invoice_issue`, retry like camps.
- `kids-mapper.ts`: title `Kids Academy <semester> — <child>`; lines: `<n> sessions × CHF <rate> (<duration> min, <days> day(s)/week, from <start_week>)`, then negative lines `Sibling discount <pct> %`, `Adjustment: <reason>` when not zero. Total must equal `kids_enrolments.total_amount` to the cent. Line texts in the registration language.
- Contact: if the registration has `billing_address`, use (and create once) the Bexio contact in `billing_contact_external_id`; otherwise the parent's usual contact.
- Late fee: `issueKidsLateFee(deps, enrolmentId)`, idempotency key `kids-enrolment:<id>:late-fee:v1`, API reference `agc:kids-enrolment:<id>:late-fee`, operation kind `kids_late_fee_issue`, one line `Late fee <pct> % — invoice <nr>`; same contact as the semester invoice.
- `reconciliation-service.ts`: documents with `kids_enrolment_id` → when fully `paid`, call `activate_kids_enrolment` once and log `kids.payment.reconciled`; partial, cancelled or credited documents never activate. Pending `kids_invoice_issue` operations are retried in the existing retry loop.

## 7. Emails (all through `mailer.ts`)

All parent emails in the registration language.

| When | To | Content |
|---|---|---|
| Registration submitted | academy and parent | short summary + registration PDF attached |
| Days assigned + invoice | parent | child, semester, group(s), weekdays and times, start week, sessions, total, invoice PDF attached |
| 20 days after invoice, unpaid | parent | reminder: amount, invoice number, late fee if still unpaid one month after the invoice date |
| 30 days after invoice, unpaid | parent | late-fee invoice PDF attached |
| (none at purchase) | | confirmation on screen and in the profile |

## 8. Scheduled Edge Function `kids-collection-run` (daily, `pg_cron` 07:00 UTC ≈ 08:00 Zurich)

Called only by the scheduler with header `x-scheduler-secret` (existing vault secret `bexio_scheduler_secret`, as `membership-collection-run` in `0025`); no new secret. Steps, each idempotent:
1. Retry registration emails/PDFs whose timestamps are null.
2. Retry pending `kids_invoice_issue` and `kids_late_fee_issue` operations.
3. Reminders: `waiting_payment`, semester invoice not fully paid, `invoice_issued_at ≤ today − 20 days`, `reminder_sent_at` null → send, set `reminder_sent_at`, event `reminder_sent`.
4. Late fees: same, `≤ today − 30 days`, `late_fee_document_id` null → issue fee invoice of `late_fee_pct` × `total_amount`, email it, event `late_fee_issued`.
Returns counts per step; logs without personal data.
