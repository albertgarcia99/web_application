# Contracts: Automatic Membership enrolment

## Database RPCs (PostgREST)

### `admin_create_membership_from_booking(p_booking_id uuid) → json`

- Caller: Admin (authenticated JWT; `is_admin()` is checked inside).
- Returns one of:
  - `{ "membership_id": uuid, "status": "pending_payment" }`;
  - `{ "error": "not_subscription" | "already_enrolled" | "inactive_client" | "not_found" }`.
- Idempotent: a second call returns `already_enrolled`.

### `activate_membership_from_booking(p_booking_id uuid, p_now timestamptz) → json`

- Caller: service role only (`bexio-reconcile`).
- Returns one of: `{ "activated": true }`; `{ "activated": false, "reason": "not_purchase" | "not_pending" | "inactive_client" | "no_membership" }`.
- Never raises for business reasons. A raised error is a real failure and is logged by the caller.

## `bexio-reconcile` (existing Edge Function, `verify_jwt` off, scheduler secret)

- New dependency in `runReconciliation`: `onBookingPaid?(bookingId: string, now: Date) => Promise<void>`. It is called once, when a non-membership, non-camp document with `booking_id` moves to `paid` for the first time (`previousStatus !== 'paid'`).
- A failure is caught and logged, as for `onCampConfirmed`. It never fails the reconcile run.
- The response shape does not change.

## Admin UI (`src/components/admin/MembershipManagementPanel.jsx`)

- A badge "From purchase" on `origin = 'purchase'` rows.
- "No group yet": a Group select that saves `group_id`.
- A section "Needs attention", from `membership_needs_attention`, with a "Create membership" button on backlog rows (calls the RPC above).

## Client view

- `fetchMyMemberships` shows purchase Memberships and handles a missing Group ("Group to be assigned by the academy").
