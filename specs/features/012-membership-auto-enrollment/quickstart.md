# Quickstart: validate automatic Membership enrolment

## Automated checks (on the developer machine)

- `npm run lint` and `npm test`: Vitest for the Admin panel helpers and the client view.
- `deno test --allow-env --allow-net=none` in `supabase/functions/`: reconcile calls `onBookingPaid` once on the first `paid`, not on `partially_paid`, and not twice.
- `tests/sql/0028_f109p2_membership_auto_enrolment.test.sql`: RLS, grants, the CHECKs, the duplicate index, and that `create_membership_charges` skips rows without a Group.

## Production order (each step only after the product owner's yes)

1. Dry run, then apply `0028` as one timestamped migration from a scratch workdir. Do not run a plain `db push`.
2. Redeploy `bexio-reconcile`.
3. Merge the PR so Vercel publishes the Admin panel changes.

## Scenarios for the product owner (Vercel preview or live, with a test client)

1. **Purchase creates the Membership.** Sign in as a test client and buy an Adult Membership product. In Admin → Memberships, a "From purchase" row in Pending Payment, with no Group, appears and is listed under "Needs attention".
2. **Individual lesson.** Buy an individual lesson. No Membership is created.
3. **Repeat purchase.** Buy the same product again with the same test client. No second Membership is created, and a "duplicate purchase" item appears.
4. **Payment activates it.** Mark the first invoice as paid in Bexio. Within an hour, the Membership is Active.
5. **Assign the Group.** Choose a Group for the row. It leaves "Needs attention", and from the next 1st it is invoiced.
6. **Past purchases.** "Needs attention" lists the old membership purchases. Press "Create membership" on one. It becomes Pending Payment without a Group.
7. **Manual control.** Activate or cancel a purchase Membership by hand. The later payment does not change it.

Clean up test bookings and Memberships afterwards through the Admin panel (cancel, then expire), not by deleting rows.
