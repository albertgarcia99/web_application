# Quickstart: verify 016

## On the computer (gate)

```powershell
npx eslint . --quiet --ignore-pattern ".claude/**"
```

```powershell
npm test
```

```powershell
cd supabase/functions; deno test -A instagram-feed
```

The SQL assertions in `tests/sql/0034_f016_site_reviews_instagram.test.sql` are run after applying the migration (with explicit permission).

## Prerequisites in production (each one with the person's explicit permission)

1. Migration `0034_f016_site_reviews_instagram.sql` applied.
2. Function `instagram-feed` deployed.
3. In `/new/admin`, «Website» tab: the person pastes the Instagram token they generated in their browser, logged in to Meta.

## Scenarios (on the Vercel preview, at /new)

| # | Steps | Expected |
|---|---|---|
| 1 | Open `/new` with Instagram not connected | «Follow the journey» shows only the Instagram link, with no tiles |
| 2 | Connect Instagram in the Admin, reload `/new` | 4 tiles with the 4 latest posts; Reels show their cover |
| 3 | Click a tile | The post opens on Instagram in a new tab |
| 4 | With 0 published reviews, open `/new` | The «Words that matter» section does not appear |
| 5 | Signed in, `/new/profile` → «Your review»: 5 stars, text, name → Send | Message «the academy will review it»; status «Pending review»; it does not appear on `/new` |
| 6 | Send with no stars or no text | The form says what is missing; nothing is saved |
| 7 | Admin → «Website» → approve the review | It appears on `/new` with stars, text and the chosen name (never the email) |
| 8 | Admin → hide it | It disappears from `/new`; the author sees «Not published» |
| 9 | Signed out, open `/new` with reviews published | Reviews are visible plus «Write a review», which takes you to log in |
| 10 | Change the language to DE/FR/IT | The texts of the form, the messages and the Admin tab are translated |
