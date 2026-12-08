# Data model: 016

Migration: `supabase/migrations/0034_f016_site_reviews_instagram.sql` (number checked on 2026-12-08; re-check with `supabase migration list` before applying).

## Table `public.site_reviews`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid PK | `gen_random_uuid()` |
| `author_id` | uuid NOT NULL | FK `auth.users(id)` ON DELETE CASCADE · **UNIQUE** (one per account) |
| `rating` | smallint NOT NULL | CHECK 1–5 |
| `body` | text NOT NULL | CHECK `char_length(btrim(body))` between 1 and 500 |
| `display_name` | text NOT NULL | CHECK `char_length(btrim(display_name))` between 1 and 60 |
| `status` | text NOT NULL DEFAULT `'pending'` | CHECK in `pending`, `published`, `rejected`, `hidden` |
| `created_at` | timestamptz NOT NULL DEFAULT now() | |
| `updated_at` | timestamptz NOT NULL DEFAULT now() | trigger |
| `decided_at` | timestamptz | admin only |
| `decided_by` | uuid | admin only |

**RLS** (enabled):

| Policy | Role | Operation | Condition |
|---|---|---|---|
| own select | authenticated | SELECT | `author_id = auth.uid()` |
| own insert | authenticated | INSERT | `WITH CHECK author_id = auth.uid()` |
| own update while pending | authenticated | UPDATE | `USING author_id = auth.uid() AND status = 'pending'` · `WITH CHECK author_id = auth.uid()` |
| admin all | authenticated | SELECT, UPDATE | `public.is_admin()` |

There is no DELETE for anyone, except by cascade when the account is deleted. `anon` has no grant on the table.

**Triggers**:
- `site_reviews_before_insert`:
  - `status := 'pending'`.
  - `decided_at := null`, `decided_by := null`.
  - `body` and `display_name` are trimmed (`btrim`).
- `site_reviews_before_update`:
  - **If `is_admin()` and the admin is not the author**:
    - Changing `rating`, `body`, `display_name` or `author_id` raises an error.
    - If `status` changes: `decided_at := now()`, `decided_by := auth.uid()`.
  - **If not**: `status := 'pending'`, `decided_* := null`.
  - In both cases, `updated_at := now()`.

**State diagram**:

```mermaid
stateDiagram-v2
  [*] --> pending: author writes
  pending --> pending: author edits
  pending --> published: admin approves
  pending --> rejected: admin rejects
  published --> hidden: admin hides
  hidden --> published: admin publishes again
  rejected --> published: admin changes their mind
```

## RPC `public.list_public_site_reviews(p_limit int default 3)`

A `SECURITY DEFINER` function (same pattern as `list_public_kids_groups` in 0029) instead of a view, so the table keeps no `anon` grant and the Supabase advisor does not flag a definer view.
- Returns `id, rating, body, display_name, published_at = coalesce(decided_at, created_at)` for `status = 'published'`, newest first, limit clamped to 1–12.
- `EXECUTE` for `anon, authenticated`.
- No `author_id` and no email.

## RPC `public.site_reviews_admin_list()`

- `SECURITY DEFINER`, `search_path = public`.
- If not `is_admin()`, it raises `forbidden`.
- It returns every review, plus `author_email` (`auth.users.email`) and `author_name` (`profiles.full_name`).
- Order: `pending` first, then `created_at desc`.
- Execution is granted only to `authenticated`.

## Table `public.instagram_feed` (singleton)

| Column | Type | Rule |
|---|---|---|
| `id` | smallint PK | CHECK `id = 1` |
| `status` | text NOT NULL DEFAULT `'not_connected'` | CHECK in `not_connected`, `connected`, `requires_reauth` |
| `token_secret` | text | Vault NAME (`instagram_access_token`), never the value |
| `token_expires_at` | timestamptz | |
| `token_refreshed_at` | timestamptz | |
| `username` | text | account name, read when connecting (to check it is @agc.padelacademy) |
| `posts` | jsonb NOT NULL DEFAULT `'[]'` | up to 4 `{id, type, image_url, permalink, timestamp}` |
| `fetched_at` | timestamptz | |
| `last_ok_at` | timestamptz | |
| `last_error` | text | sanitized, no token |
| `updated_at` | timestamptz NOT NULL DEFAULT now() | |

**RLS**:
- Enabled. Policy «admin select» (`is_admin()`).
- No write policy: only the `service_role` (Edge Function) writes.
- The row `id = 1` is inserted by the migration with `not_connected`.
