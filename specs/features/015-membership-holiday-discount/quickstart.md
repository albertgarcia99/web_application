# Quickstart: verify the holiday discount

## On the computer (agent)

```powershell
npm run lint -- --ignore-pattern ".claude/**"
npm test
deno test --allow-env --allow-net=none supabase/functions/
```

All green before the pull request.

## Production database (after the person's explicit yes)

1. Install the Supabase CLI if missing, person signs in in the browser.
2. `supabase migration list` → confirm the last applied number; renumber the file if `0033` is taken.
3. Copy the migration to a temp workdir as `YYYYMMDDHHMMSS_0033_f117_membership_holiday_discount.sql`, `db push --dry-run`, then `db push --yes`.
4. Run `tests/sql/0033_f117_membership_holiday_discount.test.sql`: every SELECT returns `true`.
5. Read-only check of live Groups: weekdays of active adult Groups with members, to know who is affected in January 2027.

## Edge Function (after the person's explicit yes)

`supabase functions deploy membership-collection-run --no-verify-jwt` from the branch the person names. Before: Deno tests green.

## Scenarios for the person (Vercel preview, Admin account)

1. **List pre-filled** — Admin → "No-class days": 11 days are listed: 01.01, 02.01, 26.03, 29.03, 06.05, 17.05, 01.08, 24.12, 25.12, 26.12 and 31.12.2027. 27.05, 15.08 and 01.11 are not (classes run). *(Needs the migration in production; the preview uses the production database.)*
2. **Add and remove** — add 24.02.2027 "Academy holiday, test"; it appears; delete it; it disappears.
3. **Lock** — try to add a day in December 2026: the screen says the month is already invoiced.
4. **Both websites** — the same tab exists in the current Admin and in `/new/admin`.
5. **Member view** — after 1 January: a Friday member sees `CHF 80.00` and the line `CHF 100.00 − CHF 20.00 holiday discount (01.01.2027, 1 of 5 sessions)` (amounts depend on their price).

## On 1 January 2027 (Admin)

- Collections tab: Friday members show the discount line; others the full price.
- Bexio: a Friday member's invoice has two lines and the right total; the email total matches.
