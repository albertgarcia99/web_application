# Contract: Edge Function `instagram-feed`

`POST /functions/v1/instagram-feed`, called with `supabase.functions.invoke` (anon key, or the session token for admin actions). All responses are JSON.

## `{ action: 'feed' }` (public)

Response `200`:

```json
{ "posts": [ { "id": "1789…", "type": "REELS", "image_url": "https://…", "permalink": "https://www.instagram.com/reel/…/", "timestamp": "2026-12-01T18:00:00+0000" } ] }
```

- 0 to 4 posts, newest first. `type` ∈ `IMAGE | VIDEO | REELS | CAROUSEL_ALBUM`.
- Not connected, expired token, or Instagram down with no cache under 24 hours old: `{ "posts": [] }` with `200`. The home page shows only the link.
- It never includes the token, the expiry date or errors.
- `Cache-Control: public, max-age=300`.

## `{ action: 'status' }` (admin)

- Without a session, or the session is not `profiles.role = 'admin'`: `403 { "error": "forbidden" }`.
- `200`:
  ```json
  { "status": "connected|not_connected|requires_reauth", "username": "agc.padelacademy", "token_expires_at": "…", "last_ok_at": "…", "last_error": "…", "post_count": 4 }
  ```

## `{ action: 'connect', token: '<long-lived token>' }` (admin)

1. The function validates the token with `GET graph.instagram.com/me?fields=username`.
   - If the token is invalid: `400 { "error": "invalid_token" }`. Nothing is saved.
2. It saves the token in Vault as `instagram_access_token`.
3. It sets `status='connected'`, saves `username`, and sets `token_expires_at = now() + 60 days`.
4. It forces a feed fetch.
5. `200`: the same response as `status`.

The token is never logged, never returned, and never stored in the browser.

## `{ action: 'disconnect' }` (admin)

1. It deletes the secret from Vault.
2. It sets `status='not_connected'`, `posts='[]'` and `username=null`.
3. `200`: the same response as `status`.

## Internal behaviour of `feed`

1. If `fetched_at` is less than 55 minutes old, it returns the cached `posts`.
2. Otherwise it reads the token from Vault.
3. If the token is more than 24 hours old and expires in less than 20 days, it calls `refresh_access_token`. Then it saves the new token and the new expiry date.
4. It calls `GET /me/media?fields=id,media_type,media_url,thumbnail_url,permalink,timestamp&limit=8`.
5. It maps the first 4 posts that have an image (`thumbnail_url` for VIDEO/REELS, `media_url` otherwise) and that have a `permalink`.
6. It saves `posts`, `fetched_at` and `last_ok_at`, and clears `last_error`.
7. If Instagram returns 190/OAuthException, the status becomes `status='requires_reauth'`.
8. For any other error, it saves a sanitized `last_error`, and returns the previous cache if it is less than 24 hours old, otherwise `[]`.
