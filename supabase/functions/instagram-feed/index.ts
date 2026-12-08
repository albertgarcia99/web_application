/**
 * instagram-feed — the latest Instagram posts for the home page of /new (feature 016).
 * Contract: specs/features/016-home-instagram-reviews/contracts/instagram-feed.md
 *
 * Actions (POST JSON):
 *   {action:'feed'}               → {posts} (public; always 200, [] on any problem)
 *   {action:'status'}             → connection status (admin)
 *   {action:'connect', token}     → validate + store the token in Vault (admin)
 *   {action:'disconnect'}         → delete the token, clear the cache (admin)
 *
 * The Instagram token lives only in Vault (billing_*_secret RPCs from 0003).
 * It is never logged, never returned and never stored in public.instagram_feed.
 */

import { deleteSecret, readSecret, writeSecret } from "../_shared/billing/vault.ts";
import { canAdminister, parseProfileAccess } from "../_shared/profile-access.ts";
import {
  decodeStoredToken,
  encodeStoredToken,
  expiresAtFrom,
  isAuthError,
  isCacheFresh,
  isWithinFallback,
  mapMedia,
  pickInstagramAccount,
  type Post,
  sanitizeError,
  shouldRefreshToken,
  type StoredToken,
} from "./instagram.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const GRAPH = "https://graph.instagram.com";
const FB_GRAPH = "https://graph.facebook.com/v21.0";
const TOKEN_NAME = "instagram_access_token";
const MEDIA_FIELDS = "id,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json", ...extra },
  });
}

function log(event: Record<string, unknown>): void {
  console.log(JSON.stringify({ component: "instagram-feed", ...event }));
}

// --- Service-role DB helpers (this function is the only writer) ---------------

interface FeedRow {
  status: "not_connected" | "connected" | "requires_reauth";
  token_secret: string | null;
  token_expires_at: string | null;
  token_refreshed_at: string | null;
  username: string | null;
  posts: Post[];
  fetched_at: string | null;
  last_ok_at: string | null;
  last_error: string | null;
}

const serviceHeaders = {
  apikey: SERVICE_ROLE_KEY,
  Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
};

async function readRow(): Promise<FeedRow> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/instagram_feed?id=eq.1&select=*`, {
    headers: serviceHeaders,
  });
  if (!res.ok) throw new Error(`instagram_feed read failed: ${res.status}`);
  const rows = (await res.json()) as FeedRow[];
  if (!rows[0]) throw new Error("instagram_feed row missing");
  return { ...rows[0], posts: Array.isArray(rows[0].posts) ? rows[0].posts : [] };
}

async function updateRow(fields: Partial<FeedRow>): Promise<void> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/instagram_feed?id=eq.1`, {
    method: "PATCH",
    headers: { ...serviceHeaders, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ ...fields, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) throw new Error(`instagram_feed update failed: ${res.status}`);
}

// --- Admin check (same as bexio-oauth) ---------------------------------------

async function requireAdmin(req: Request): Promise<{ userId: string } | Response> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "forbidden" }, 403);
  const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${token}` },
  });
  if (!userRes.ok) return json({ error: "forbidden" }, 403);
  const user = (await userRes.json()) as { id?: string };
  if (!user.id || !/^[0-9a-f-]{36}$/i.test(user.id)) return json({ error: "forbidden" }, 403);
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/profiles?id=eq.${user.id}&select=role,is_active`,
    { headers: serviceHeaders },
  );
  if (!res.ok) return json({ error: "forbidden" }, 403);
  const rows = (await res.json()) as { role?: string; is_active?: boolean }[];
  if (!canAdminister(parseProfileAccess(rows[0]))) return json({ error: "forbidden" }, 403);
  return { userId: user.id };
}

// --- Instagram calls (the token only travels in the query string to Instagram) --

class InstagramError extends Error {
  constructor(message: string, readonly auth: boolean) {
    super(message);
  }
}

async function graphGet(
  path: string,
  params: Record<string, string>,
  base = GRAPH,
): Promise<unknown> {
  const url = new URL(`${base}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (body as { error?: { code?: unknown; type?: unknown } } | null)?.error;
    throw new InstagramError(
      `instagram ${path} ${res.status} code=${String(err?.code ?? "")} type=${
        String(err?.type ?? "")
      }`,
      isAuthError(body),
    );
  }
  return body;
}

async function fetchInstagramUsername(token: string): Promise<string> {
  const body = (await graphGet("/me", { fields: "username", access_token: token })) as {
    username?: unknown;
  };
  if (typeof body?.username !== "string") throw new InstagramError("no username", true);
  return body.username;
}

async function refreshToken(token: string): Promise<{ token: string; expiresIn?: number }> {
  const body = (await graphGet("/refresh_access_token", {
    grant_type: "ig_refresh_token",
    access_token: token,
  })) as { access_token?: unknown; expires_in?: unknown };
  if (typeof body?.access_token !== "string") throw new InstagramError("refresh failed", false);
  return {
    token: body.access_token,
    expiresIn: typeof body.expires_in === "number" ? body.expires_in : undefined,
  };
}

/** Works out which kind of token was pasted and which Instagram account it reaches. */
async function identifyToken(token: string): Promise<{ stored: StoredToken; username: string }> {
  try {
    const username = await fetchInstagramUsername(token);
    return { stored: { kind: "instagram", token }, username };
  } catch {
    // Not an Instagram Login token: try it as a Meta (Facebook) token.
  }
  const body = await graphGet(
    "/me/accounts",
    { fields: "instagram_business_account{id,username}", limit: "50", access_token: token },
    FB_GRAPH,
  );
  const account = pickInstagramAccount(body);
  if (!account) throw new InstagramError("no instagram account linked to a page", true);
  return {
    stored: { kind: "facebook", token, igUserId: account.id },
    username: account.username,
  };
}

async function fetchPosts(stored: StoredToken): Promise<Post[]> {
  const params = { fields: MEDIA_FIELDS, limit: "8", access_token: stored.token };
  const body =
    (stored.kind === "facebook"
      ? await graphGet(`/${stored.igUserId}/media`, params, FB_GRAPH)
      : await graphGet("/me/media", params)) as { data?: unknown };
  return mapMedia(body?.data);
}

// --- Actions -------------------------------------------------------------------

function publicPosts(posts: Post[]): { posts: Post[] } {
  return {
    posts: posts.map(({ id, type, image_url, permalink, timestamp }) => ({
      id,
      type,
      image_url,
      permalink,
      timestamp,
    })),
  };
}

/** Fetches from Instagram when the cache is old. Returns the posts to show. */
async function loadFeed(row: FeedRow, force = false): Promise<Post[]> {
  const now = new Date();
  if (row.status !== "connected") return [];
  if (!force && isCacheFresh(row.fetched_at, now)) return row.posts;

  try {
    const secret = await readSecret(TOKEN_NAME);
    if (!secret) {
      await updateRow({ status: "not_connected", posts: [], fetched_at: now.toISOString() });
      return [];
    }
    let stored = decodeStoredToken(secret);
    if (
      stored.kind === "instagram" &&
      shouldRefreshToken(row.token_refreshed_at, row.token_expires_at, now)
    ) {
      try {
        const refreshed = await refreshToken(stored.token);
        stored = { kind: "instagram", token: refreshed.token };
        await writeSecret(TOKEN_NAME, encodeStoredToken(stored));
        await updateRow({
          token_refreshed_at: now.toISOString(),
          token_expires_at: expiresAtFrom(now, refreshed.expiresIn),
        });
        log({ event: "token_refreshed" });
      } catch (e) {
        if (e instanceof InstagramError && e.auth) throw e;
        log({ event: "token_refresh_failed", error: sanitizeError(e) });
      }
    }
    const posts = await fetchPosts(stored);
    await updateRow({
      posts,
      fetched_at: now.toISOString(),
      last_ok_at: now.toISOString(),
      last_error: null,
    });
    return posts;
  } catch (e) {
    const message = sanitizeError(e);
    log({ event: "feed_failed", error: message });
    const stillValid = isWithinFallback(row.last_ok_at, now) ? row.posts : [];
    const auth = e instanceof InstagramError && e.auth;
    await updateRow({
      last_error: message,
      // Try again in the next cache window, not on every page view.
      fetched_at: now.toISOString(),
      posts: auth ? [] : stillValid,
      ...(auth ? { status: "requires_reauth" as const } : {}),
    }).catch(() => {});
    return auth ? [] : stillValid;
  }
}

function statusBody(row: FeedRow) {
  return {
    status: row.status,
    username: row.username,
    token_expires_at: row.token_expires_at,
    last_ok_at: row.last_ok_at,
    last_error: row.last_error,
    post_count: row.posts.length,
  };
}

async function handleFeed(): Promise<Response> {
  const cache = { "Cache-Control": "public, max-age=300" };
  try {
    const row = await readRow();
    return json(publicPosts(await loadFeed(row)), 200, cache);
  } catch (e) {
    log({ event: "feed_unavailable", error: sanitizeError(e) });
    return json({ posts: [] }, 200, cache);
  }
}

async function handleConnect(token: unknown): Promise<Response> {
  if (typeof token !== "string" || token.trim().length < 20 || token.length > 1000) {
    return json({ error: "invalid_token" }, 400);
  }
  const clean = token.trim();
  let identified: { stored: StoredToken; username: string };
  try {
    identified = await identifyToken(clean);
  } catch (e) {
    log({ event: "connect_rejected", error: sanitizeError(e) });
    return json({ error: "invalid_token" }, 400);
  }
  const now = new Date();
  const { stored, username } = identified;
  await writeSecret(TOKEN_NAME, encodeStoredToken(stored));
  await updateRow({
    status: "connected",
    token_secret: TOKEN_NAME,
    username,
    token_refreshed_at: now.toISOString(),
    // A Meta system user token does not expire; an Instagram one lasts 60 days.
    token_expires_at: stored.kind === "instagram" ? expiresAtFrom(now) : null,
    fetched_at: null,
    last_error: null,
  });
  log({ event: "connected", username, kind: stored.kind });
  await loadFeed(await readRow(), true);
  return json(statusBody(await readRow()));
}

async function handleDisconnect(): Promise<Response> {
  await deleteSecret(TOKEN_NAME);
  await updateRow({
    status: "not_connected",
    token_secret: null,
    username: null,
    posts: [],
    token_expires_at: null,
    token_refreshed_at: null,
    fetched_at: null,
    last_error: null,
  });
  log({ event: "disconnected" });
  return json(statusBody(await readRow()));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let body: { action?: unknown; token?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const action = typeof body.action === "string" ? body.action : "feed";

  if (action === "feed") return await handleFeed();
  if (!["status", "connect", "disconnect"].includes(action)) {
    return json({ error: "unknown_action" }, 400);
  }

  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;

  try {
    if (action === "status") return json(statusBody(await readRow()));
    if (action === "connect") return await handleConnect(body.token);
    return await handleDisconnect();
  } catch (e) {
    log({ event: "admin_action_failed", action, error: sanitizeError(e) });
    return json({ error: "unavailable" }, 500);
  }
});
