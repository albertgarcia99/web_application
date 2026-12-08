# Tasks: Home of the new web: real Instagram and real reviews

**Input**: [spec.md](./spec.md), [plan.md](./plan.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Branch**: `sdd/016-home-instagram-reviews` (from `origin/main`).

**Tests**: included. The constitution requires tests for `src/lib/` and for Edge Functions, plus an RLS checklist (plan).

**Out of scope for these tasks**: applying the migration and deploying the function in production. Each of those needs the person's explicit permission and is done after the PR (T031, T032).

## Phase 1: Setup

- [X] T001 Check the next free migration number: `ls supabase/migrations` on `origin/main`, and the open branches (`git ls-tree` of `origin/sdd/*`, including 015 holiday discount). Rename `0033` in plan.md, data-model.md and quickstart.md if the number is taken, in `specs/features/016-home-instagram-reviews/`.
- [X] T002 Bring in the prototype with the empty slots from PR #17: if `sdd/new-frontend-translations` is not merged yet, copy `public/prototypes/agc-v28.html` from that branch (`git checkout origin/sdd/new-frontend-translations -- public/prototypes/agc-v28.html`) and say so in the commit. Check that the tiles `#instagram .genz-ig-tile[data-ig=0..3]` exist with `data-slot="instagram-N"`, and that `#reviews .reviews-grid` exists, empty, with the CSS `#reviews:has(.reviews-grid:empty){display:none}`.

## Phase 2: Foundational (blocks all stories)

- [X] T003 Write the migration `supabase/migrations/0034_f016_site_reviews_instagram.sql` according to [data-model.md](./data-model.md):
  - The table `site_reviews`, with its CHECKs and `UNIQUE(author_id)`.
  - Its RLS: own select, insert and update while `pending`, plus admin select and update.
  - The triggers `site_reviews_before_insert` and `site_reviews_before_update`.
  - The function `list_public_site_reviews(p_limit)` (SECURITY DEFINER, EXECUTE for anon and authenticated) instead of a view.
  - The RPC `site_reviews_admin_list()` (SECURITY DEFINER, `is_admin()` check, REVOKE from PUBLIC and anon, GRANT to authenticated).
  - The singleton table `instagram_feed`, with RLS (admin select only) and the `id = 1` row inserted with `not_connected`.
  - Use `CREATE … IF NOT EXISTS` and `DROP POLICY IF EXISTS` as in 0003.
- [X] T004 [P] Write the SQL assertions in `tests/sql/0034_f016_site_reviews_instagram.test.sql`, covering points 1–6 of the RLS checklist in plan.md. Copy the style of `tests/sql/0032_f118_kids_write_privileges.test.sql`: BEGIN … ROLLBACK, impersonating anon, authenticated and admin with `set local role` and `request.jwt.claims`.
- [X] T005 [P] Add the new UI texts (English key, plus ES/DE/FR/IT) to `src/pages/new-frontend/uiStrings.js`:
  - Section «Your review»: «Stars», «Your review», «Name to show», «Send», «Save changes».
  - The 4 validation messages from `contracts/site-reviews.md` and the thank-you message.
  - Statuses: «Pending review», «Published», «Not published».
  - «Write a review», «Sign in to write a review».
  - Admin tab «Website», «Reviews», «Approve», «Reject», «Hide», «Publish again», «No reviews yet».
  - Instagram: «Connected as {username}», «Not connected», «Needs reconnecting», «Paste the Instagram token», «Connect», «Disconnect», «Token expires on {date}», «Last update {date}».

## Phase 3: User Story 1: Instagram on the home page (P1)

**Goal**: the 4 latest posts appear around the link, and if there is no data only the link stays.

**Independent test**: quickstart scenarios 1–3.

- [X] T006 [P] [US1] Write the pure helpers in `supabase/functions/instagram-feed/instagram.ts`:
  - `mapMedia(items)`: up to 4 posts `{id,type,image_url,permalink,timestamp}`, with `thumbnail_url` for VIDEO/REELS and `media_url` otherwise; it drops posts with no image or no permalink.
  - `isCacheFresh(fetchedAt, now)`: true if under 55 minutes.
  - `shouldRefreshToken(refreshedAt, expiresAt, now)`: token older than 24 hours and fewer than 20 days left.
  - `isAuthError(body)`: code 190 or OAuthException.
  - `sanitizeError(e)`: no tokens or URLs carrying `access_token`.
- [X] T007 [P] [US1] Write the Deno tests in `supabase/functions/instagram-feed/instagram.test.ts` for the helpers in T006: Reel uses the cover, carousel uses the first image, a post without a permalink is dropped, cache at 54 and 56 minutes, token refresh at the limits, and `sanitizeError` strips `access_token=`.
- [X] T008 [US1] Write the function `supabase/functions/instagram-feed/index.ts` according to [contracts/instagram-feed.md](./contracts/instagram-feed.md):
  - Actions `feed` (public), `status`, `connect` and `disconnect` (admin). The admin check uses `parseProfileAccess`/`canAdminister` from `_shared/profile-access.ts` with `auth.getUser(token)`.
  - The token goes through `readSecret`, `writeSecret` and `deleteSecret` from `_shared/billing/vault.ts`, under the name `instagram_access_token`.
  - Writes to `instagram_feed` use the service role.
  - CORS like the other functions.
  - `feed` always answers 200 with `{posts}`, and it is `[]` on any error.
  - Never log the token.
- [X] T009 [P] [US1] Write `src/lib/instagramFeed.js`:
  - `fetchInstagramFeed()` calls `functions.invoke('instagram-feed', {body:{action:'feed'}})` and returns `posts` or `[]` (also when the function does not exist yet).
  - Plus `adminInstagramStatus()`, `adminConnectInstagram(token)` and `adminDisconnectInstagram()`.
  - Add `src/lib/instagramFeed.test.js` with a mocked client: error → `[]`, data → posts.
- [X] T010 [P] [US1] Write `src/pages/new-frontend/homeFill.js` with the function `fillInstagram(doc, posts)`:
  - Fill tiles 0..N-1. Each `img` gets `src = image_url` and `alt` «AGC Padel Academy on Instagram». Wrap each tile in, or turn it into, an `<a href=permalink target="_blank" rel="noopener">`.
  - Remove the tiles left over.
  - With 0 posts, remove all tiles.
  - DOM only, no `innerHTML` with data.
  - Add `src/pages/new-frontend/homeFill.test.js` with jsdom or a minimal DOM document (check what Vitest has available, `environment: 'node'`; if there is no DOM, test with a fake document object).
- [X] T011 [US1] In `src/pages/new-frontend/NewHomePage.jsx` `onLoad`: call `fetchInstagramFeed()` and then `fillInstagram(doc, posts)`, without blocking the rest of `onLoad`, and ignoring errors (with 0 posts the tiles are removed).
- [X] T012 [US1] Add the Instagram block to `src/components/admin/WebsitePanel.jsx`:
  - Status badge (connected as @user, not connected, needs reconnecting), expiry date and last update.
  - A password-type field «Paste the Instagram token» with a «Connect» button that calls `adminConnectInstagram`. Empty the field when it finishes, and never save it to state after sending.
  - A «Disconnect» button with a confirmation.
  - All text through `useTx`.
- [X] T013 [US1] Add the «Website» tab with `<WebsitePanel />` in `src/pages/new-frontend/NewAdminPage.jsx`. The old admin (`src/pages/AdminDashboardPage.jsx`) is not touched.

**Checkpoint**: lint, tests and Deno tests green. On the preview, without the function deployed, `/new` shows only the Instagram link (scenario 1).

## Phase 4: User Story 2: Write a review (P1)

**Goal**: a signed-in person sends their review and sees it pending.

**Independent test**: quickstart scenarios 5–6.

- [X] T014 [P] [US2] Write `src/lib/siteReviews.js` according to [contracts/site-reviews.md](./contracts/site-reviews.md):
  - `validateReview({rating, body, displayName})`, which returns a list of message keys.
  - `listPublishedReviews`, `getMyReview` and `saveMyReview` (insert if there is no `existingId`, update otherwise; it never sends `status`).
- [X] T015 [P] [US2] Write `src/lib/siteReviews.test.js`: validation at the limits (0 and 6 stars, empty text, 501 characters, 61-character name); `saveMyReview` does not include `status`; `listPublishedReviews` returns `[]` on error.
- [X] T016 [US2] Write `src/pages/new-frontend/NewReviewSection.jsx` with `id="review"`:
  - Load `getMyReview(user.id)`.
  - Form: 5 clickable stars with `aria-label`, a textarea with a counter up to 500, and «Name to show», with the profile name as the suggested value.
  - Show the status of the person's own review. The form can only be edited while the review is `pending` or there is none.
  - On send, validate and save, and show the thank-you message.
  - All text through `useTx`, with `nf-*` styles.
- [X] T017 [US2] Mount `<NewReviewSection />` in `src/pages/new-frontend/NewProfilePage.jsx` after `KidsEnrolmentsSection`. If the URL has `#review`, scroll to it.

**Checkpoint**: on the preview, with the migration applied, a review is saved as «Pending review». Without the migration, the section shows a friendly error and does not break the profile.

## Phase 5: User Story 3: Approve reviews in the Admin (P1)

**Goal**: the admin approves, rejects, hides and publishes again.

**Independent test**: quickstart scenarios 7–8.

- [X] T018 [P] [US3] Add `listAllReviewsForAdmin()` (`rpc('site_reviews_admin_list')`) and `setReviewStatus(id, status)` to `src/lib/siteReviews.js`, with tests in `src/lib/siteReviews.test.js` (only the 4 allowed statuses are sent; an unknown status throws an error without calling the client).
- [X] T019 [US3] Add the «Reviews» block to `src/components/admin/WebsitePanel.jsx`:
  - A list with pending ones first. Each row shows stars, text, name to show, author (name and email), date and status.
  - Buttons by status:
    - pending: Approve, Reject.
    - published: Hide.
    - hidden or rejected: Publish again.
  - A toast on each change, then reload the list.
  - Show «No reviews yet» when the list is empty.

## Phase 6: User Story 4: Show the reviews on the home page (P2)

**Goal**: the home page shows up to 3 approved reviews; with 0 the section does not exist.

**Independent test**: quickstart scenarios 4, 7, 8 and 9.

- [X] T020 [P] [US4] Add `fillReviews(doc, reviews, { writeHref, writeLabel })` to `src/pages/new-frontend/homeFill.js`:
  - It builds `.review` cards like the old ones (`.stars` with ★ according to `rating`, then `p` with `body` cut at 220 characters with «…», then `small` with `display_name`), always with `textContent`.
  - With 0 reviews it leaves `.reviews-grid` empty, so the CSS hides the section.
  - With 1 or more it adds a «Write a review» link (`target="_top"`) after the grid.
  - Add the tests to `homeFill.test.js`.
- [X] T021 [US4] In `src/pages/new-frontend/NewHomePage.jsx` `onLoad`:
  - Call `listPublishedReviews(3)` and then `fillReviews`.
  - `writeHref` is `/new/profile#review` with a session, or `/new/login` without one (`useAuth`).
  - The label is translated with `useTx`.

## Phase 7: Polish & cross-cutting

- [X] T022 [P] Check that nothing outside `/new` changes: `git diff --stat origin/main` touches only the new files, `src/pages/new-frontend/*`, `src/components/admin/WebsitePanel.jsx`, `src/lib/{siteReviews,instagramFeed}*`, `supabase/functions/instagram-feed/*`, the migration and its test, and the specs.
- [X] T023 [P] Search the repo for leftover example reviews (`Placeholder`, `Space for a`) in `public/prototypes/agc-v28.html` and `src/`. There must be none (FR-014).
- [X] T024 Gate: `npx eslint . --quiet --ignore-pattern ".claude/**"`, `npm test`, `cd supabase/functions; deno test -A instagram-feed`, and `vite build` with dummy variables.
- [ ] T025 Commit per user story (US1, US2, US3, US4) on `sdd/016-home-instagram-reviews`.
- [ ] T026 Push the branch and open a PR to `origin` (with the person's yes), with the Vercel preview link and the scenarios from quickstart.md.
- [X] T027 Update `specs/features/016-home-instagram-reviews/quickstart.md` if anything changed during implementation.

## Phase 8: Production (each step with the person's explicit yes; not part of implement)

- [X] T031 Apply the migration with the CLI: `supabase migration list` first, then apply only this one and run `tests/sql/0034_…test.sql`. Before that, explain in Spanish what changes, whether it can be undone, and what happens if it fails.
- [X] T032 Deploy `instagram-feed` (Deno tests first), after explaining that no emails or charges go out.
- [ ] T033 Guide the person to generate the Instagram token in their browser (Meta, signed in as the account owner) and paste it in Admin → «Website». Claude does not see it.

## Dependencies

```mermaid
graph LR
  T001-->T003
  T002-->T010
  T003-->T004
  T005-->T012
  T005-->T016
  T006-->T008
  T008-->T009
  T009-->T011
  T010-->T011
  T009-->T012
  T012-->T013
  T014-->T016
  T016-->T017
  T014-->T018
  T018-->T019
  T013-->T019
  T014-->T020
  T020-->T021
  T011-->T021
```

- US1 and US2 are independent of each other once Phase 2 is done.
- US3 needs US2's `siteReviews.js` and US1's `WebsitePanel`/«Website» tab. If US1 is not done, T019 creates the tab.
- US4 needs `siteReviews.js` (US2), and US3 to approve reviews before there is anything to see.

## Parallel opportunities

- **Phase 2**: T004 and T005 alongside T003.
- **US1**: T006, T007, T009 and T010 at the same time, then T008, T011, T012 and T013.
- **US2**: T014 and T015 at the same time, then T016 and T017.
- **US4**: T020 can start as soon as T010 exists (same file: do it after T010).

## Implementation strategy

1. **MVP**: Phase 1 and 2, then US1 (Instagram). This is what the person asked for first, and it can be checked on the preview without the migration (only the link).
2. **Next**: US2, then US3, then US4 (reviews from start to end). Everything shows only once the migration is applied (T031).
3. One commit per story, one PR at the end, and the person merges.

> 2026-12-08: T031 done. 0034 applied to production as `20261208150000_0034_f016_site_reviews_instagram`, with the person's explicit yes. Static assertions: 14/14 true. Behaviour block: PASSED (rolled back, 0 reviews left).
> 2026-12-08: T032 done. `instagram-feed` deployed from branch `sdd/016-home-instagram-reviews` (not from `main`, at the person's request), with `--no-verify-jwt` (the function checks the admin itself). Checked: `feed` → 200 `{"posts":[]}`; `status` and `connect` without a session → 403.
