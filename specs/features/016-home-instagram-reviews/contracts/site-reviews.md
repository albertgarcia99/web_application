# Contract: reviews (`src/lib/siteReviews.js`)

These functions use the Supabase client in the browser, governed by the RLS in [data-model.md](../data-model.md).

| Function | Who | What it does | Result |
|---|---|---|---|
| `listPublishedReviews(limit = 3)` | anyone | `from('public_site_reviews').select('id, rating, body, display_name, published_at').order('published_at', desc).limit(limit)` | `[{id, rating, body, display_name, published_at}]` (on error: `[]`) |
| `getMyReview(userId)` | signed-in user | `from('site_reviews').select('id, rating, body, display_name, status, updated_at').eq('author_id', userId).maybeSingle()` | review or `null` |
| `saveMyReview(userId, {rating, body, displayName}, existingId?)` | signed-in user | Validates on the client (1–5 stars, 1–500 characters of text, 1–60 for the name), then inserts or updates. The server always leaves the review `pending`. | the saved review |
| `listAllReviewsForAdmin()` | admin | `rpc('site_reviews_admin_list')` | reviews plus `author_email` and `author_name` |
| `setReviewStatus(id, status)` | admin | `from('site_reviews').update({ status }).eq('id', id)` with `status` in `published`, `rejected`, `hidden` or `pending` | updated row |

## Validation messages (key in English, translated in `uiStrings.js`)

- `Choose from 1 to 5 stars.`
- `Write your review (up to 500 characters).`
- `Write the name to show (up to 60 characters).`
- `Thank you! The academy will review it before publishing it.`

## Status labels shown to the author

| Status | What the author sees |
|---|---|
| `pending` | Pending review |
| `published` | Published |
| `rejected` / `hidden` | Not published |
