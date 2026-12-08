# Implementation Plan: Home of the new web: real Instagram and real reviews

**Branch**: `sdd/016-home-instagram-reviews` | **Date**: 2026-12-08 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/features/016-home-instagram-reviews/spec.md`

## Summary

The home page of the new web (`/new`) is the static prototype `public/prototypes/agc-v28.html`, which `src/pages/new-frontend/NewHomePage.jsx` loads in a same-origin iframe. That page already edits the iframe's DOM in `onLoad`. This feature fills two existing blocks of the prototype with real data, from React, through that same hook.

1. **Instagram** («Follow the journey», `#instagram .genz-ig-tile[data-ig=0..3]`):
   - A new Edge Function `instagram-feed` returns up to 4 recent posts.
   - It keeps a 1-hour cache in the singleton table `instagram_feed`.
   - The Instagram token lives only in Supabase Vault, through the existing `billing_*_secret` RPCs (migration 0003). The function refreshes it automatically.
   - An admin connects the account by pasting the token once in the new Admin («Website» tab). That field goes straight to the function and is never stored in the client.
   - If there is no data, the tiles are removed and only the central link stays.
2. **Reviews** («Words that matter», `#reviews .reviews-grid`):
   - A new table `site_reviews`, with RLS and triggers that force «pending» on every write by the author.
   - The public reads reviews through the function `list_public_site_reviews` (published only, no author data).
   - Authors write and edit their own review in `/new/profile`.
   - Admins moderate in a new «Website» tab of `/new/admin`.
   - With 0 published reviews the section stays hidden: the CSS `#reviews:has(.reviews-grid:empty)` is already in place (PR #17).

## Technical Context

**Language/Version**:
- Frontend: JavaScript (JSX), React 18, Vite 7.
- Edge Functions: TypeScript on Deno, like all the existing ones.

**Primary Dependencies**:
- `@supabase/supabase-js` (already present).
- The new web's existing Radix/Tailwind and `nf-*` components.
- No new npm packages.

**Storage**:
- Postgres: new migration `0034_f016_site_reviews_instagram.sql`.
  > Number checked on 2026-12-08: main ends at 0032, and feature 015 (holiday discount) will take 0033 when it renumbers its 0032. Re-check with `supabase migration list` before applying.
- Supabase Vault for the token.

**Testing**:
- Vitest for `src/lib/siteReviews.js`, `src/lib/instagramFeed.js` and `homeFill.js`, with a mocked client.
- Deno test for `supabase/functions/instagram-feed`, with a mocked `fetch`.
- SQL assertions in `tests/sql/0034_f016_site_reviews_instagram.test.sql`.

**Target Platform**: browser (Vercel) and Supabase Edge Functions.

**Project Type**: web app (SPA plus Supabase backend).

**Performance Goals**:
- The home page does not wait for Instagram or the reviews: both are filled in after the page loads.
- Instagram is called at most once an hour; the rest of the time the answer comes from the cache.

**Constraints**:
- RLS with least privilege.
- Token only on the server.
- Everything only under `/new`; nothing changes in the old web.
- Texts in 5 languages through `useTx` and `uiStrings.js`.

**Scale/Scope**: a handful of reviews a month, 4 posts and 1 admin.

## Constitution Check

| Principle | Status | Note |
|---|---|---|
| I. Understand before modifying | OK | Read `NewHomePage.jsx` (iframe hook), the prototype (`#instagram`, `#reviews`), migration 0003 (Vault and RPCs), `bexio-oauth`, `NewAdminPage.jsx` and `NewProfilePage.jsx`. |
| II. SDD | OK | Spec approved by the person (2026-12-08). This plan waits for their approval. |
| III. Incremental | OK | New table, view and function. Nothing existing is deleted or changed, and the old web is not touched. |
| IV. Security | OK, with checklist | RLS on `site_reviews` and `instagram_feed`. Public view without PII. Token in Vault. The function checks admin through `profiles.role` for admin actions. Checklist below. |
| V. Migrations | OK | One new numbered migration, forward only. Status columns use CHECK. No money involved. |
| VI. Documentation | OK | spec, plan, research, data-model, contracts and quickstart. |
| VII. Simplicity | OK | No OAuth flow with a Meta app: a token pasted once by the admin, refreshed automatically. No star average. One review per account. |

**RLS and Edge Function contract verification checklist (required)**:

1. `anon` cannot `select` from `site_reviews`. It can call `list_public_site_reviews`, and only rows with `status='published'` appear.
2. An `authenticated` user who is not the author does not see other people's reviews in `site_reviews`.
3. The author can `insert` only with `author_id = auth.uid()`. The trigger leaves `status='pending'` even if `published` is sent.
4. The author can `update` only while the review is `pending`, and the status stays `pending`.
5. Only `is_admin()` changes `status`. It cannot change `rating`, `body` or `display_name`, and `decided_at` and `decided_by` get filled in.
6. On `instagram_feed`, an admin can only `select`, and `anon` and `authenticated` cannot read anything. Writes happen only through the `service_role`.
7. `instagram-feed` with `{action:'feed'}` never returns the token or a `last_error` with sensitive data. `connect`, `status` and `disconnect` answer 403 without an admin.

Post-design review: no violations. Complexity Tracking is not needed.

## Project Structure

### Documentation (this feature)

```text
specs/features/016-home-instagram-reviews/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── instagram-feed.md
│   └── site-reviews.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
supabase/
├── migrations/0034_f016_site_reviews_instagram.sql   # site_reviews, triggers, RLS, view, admin RPC, instagram_feed
└── functions/instagram-feed/
    ├── index.ts        # feed (public) · connect / status / disconnect (admin)
    ├── instagram.ts    # pure helpers: map the response to 4 posts, decide when to refresh
    └── instagram.test.ts
tests/sql/0034_f016_site_reviews_instagram.test.sql

src/
├── lib/
│   ├── siteReviews.js    (+ .test.js)  # listPublished, getMine, saveMine, adminList, adminSetStatus
│   └── instagramFeed.js  (+ .test.js)  # fetchFeed, adminConnect, adminStatus, adminDisconnect
├── pages/new-frontend/
│   ├── NewHomePage.jsx        # onLoad: fill #instagram and #reviews, or remove empty tiles
│   ├── homeFill.js  (+ .test.js)  # pure functions that build tiles and cards (text via textContent)
│   ├── NewProfilePage.jsx     # + <NewReviewSection />
│   ├── NewReviewSection.jsx   # stars, text, name to show; status of my review
│   ├── NewAdminPage.jsx       # + "Website" tab
│   └── uiStrings.js           # new texts in ES/DE/FR/IT
└── components/admin/WebsitePanel.jsx  # moderate reviews + Instagram connection
```

**Structure Decision**: same layout as the rest of the repo. The logic goes in `src/lib/` (tested), the screens in `src/pages/new-frontend/` and the admin panel in `src/components/admin/`. The old web (`src/pages/*.jsx` and `AdminDashboardPage`) does not change.

## Implementation notes

- **Where to write a review**:
  - When the home section is hidden (0 reviews), the entry point is `/new/profile`, in the «Your review» section.
  - When the section is visible, a «Write a review» button is added next to the cards. With a session it goes to `/new/profile#review`; without one, to `/new/login`.
- **Iframe**: the text of the reviews is inserted with `textContent`, never `innerHTML`.
- **Instagram covers**:
  - VIDEO and REELS use `thumbnail_url`; IMAGE and CAROUSEL_ALBUM use `media_url`.
  - These URLs expire, and the 1-hour cache renews them.
- **Instagram tiles**:
  - The prototype has 4 empty tiles (`data-slot="instagram-N"`).
  - With fewer than 4 posts, the extra tiles are removed.
  - With 0 posts, all tiles are removed and `.genz-ig-row` is centered.
- **Deploy**:
  - The migration and the function deploy each need the person's explicit permission (CLAUDE.md).
  - Until the function exists, the frontend treats the error as «no posts», so only the link is shown.

## Complexity Tracking

Not needed.
