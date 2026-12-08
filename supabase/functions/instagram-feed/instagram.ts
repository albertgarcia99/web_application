/**
 * Pure helpers for instagram-feed (feature 016). No network, no env.
 * Contract: specs/features/016-home-instagram-reviews/contracts/instagram-feed.md
 */

export const MAX_POSTS = 4;
export const CACHE_MINUTES = 55;
export const STALE_FALLBACK_HOURS = 24;
export const TOKEN_LIFETIME_DAYS = 60;
export const REFRESH_MIN_AGE_HOURS = 24;
export const REFRESH_WHEN_DAYS_LEFT = 20;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export type PostType = "IMAGE" | "VIDEO" | "REELS" | "CAROUSEL_ALBUM";

export interface Post {
  id: string;
  type: PostType;
  image_url: string;
  permalink: string;
  timestamp: string | null;
}

export interface RawMedia {
  id?: unknown;
  media_type?: unknown;
  media_product_type?: unknown;
  media_url?: unknown;
  thumbnail_url?: unknown;
  permalink?: unknown;
  timestamp?: unknown;
}

const isHttpsUrl = (value: unknown): value is string =>
  typeof value === "string" && /^https:\/\/[^\s"'<>]+$/i.test(value);

const isInstagramPermalink = (value: unknown): value is string =>
  isHttpsUrl(value) && /^https:\/\/(www\.)?instagram\.com\//i.test(value);

/** The 4 newest posts that have a cover image and a link. Reels and videos use their cover. */
export function mapMedia(items: unknown): Post[] {
  if (!Array.isArray(items)) return [];
  const posts: Post[] = [];
  for (const raw of items as RawMedia[]) {
    if (posts.length >= MAX_POSTS) break;
    if (!raw || typeof raw !== "object") continue;
    const mediaType = String(raw.media_type ?? "").toUpperCase();
    const isVideo = mediaType === "VIDEO" || raw.media_product_type === "REELS";
    const image = isVideo ? raw.thumbnail_url : raw.media_url;
    if (!isHttpsUrl(image) || !isInstagramPermalink(raw.permalink)) continue;
    const type: PostType = raw.media_product_type === "REELS"
      ? "REELS"
      : mediaType === "VIDEO" || mediaType === "CAROUSEL_ALBUM"
      ? (mediaType as PostType)
      : "IMAGE";
    posts.push({
      id: String(raw.id ?? ""),
      type,
      image_url: image,
      permalink: raw.permalink,
      timestamp: typeof raw.timestamp === "string" ? raw.timestamp : null,
    });
  }
  return posts;
}

const ms = (value: string | null | undefined): number | null => {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
};

/** The cached posts are used for 55 minutes. */
export function isCacheFresh(fetchedAt: string | null | undefined, now: Date): boolean {
  const t = ms(fetchedAt);
  return t !== null && now.getTime() - t < CACHE_MINUTES * MINUTE;
}

/** When Instagram fails, the last good posts are still shown for up to 24 hours. */
export function isWithinFallback(lastOkAt: string | null | undefined, now: Date): boolean {
  const t = ms(lastOkAt);
  return t !== null && now.getTime() - t < STALE_FALLBACK_HOURS * HOUR;
}

/** Refresh when the token is at least 24 hours old and has fewer than 20 days left. */
export function shouldRefreshToken(
  refreshedAt: string | null | undefined,
  expiresAt: string | null | undefined,
  now: Date,
): boolean {
  const refreshed = ms(refreshedAt);
  const expires = ms(expiresAt);
  if (refreshed === null || expires === null) return false;
  const oldEnough = now.getTime() - refreshed >= REFRESH_MIN_AGE_HOURS * HOUR;
  const fewDaysLeft = expires - now.getTime() < REFRESH_WHEN_DAYS_LEFT * DAY;
  return oldEnough && fewDaysLeft;
}

export function expiresAtFrom(now: Date, expiresInSeconds?: unknown): string {
  const seconds = typeof expiresInSeconds === "number" && expiresInSeconds > 0
    ? expiresInSeconds
    : TOKEN_LIFETIME_DAYS * 24 * 3600;
  return new Date(now.getTime() + seconds * 1000).toISOString();
}

/** Instagram says the token is no longer valid (expired, revoked, password changed). */
export function isAuthError(body: unknown): boolean {
  const err = (body as { error?: { code?: unknown; type?: unknown } } | null)?.error;
  if (!err) return false;
  return err.code === 190 || err.type === "OAuthException";
}

/** An error text that is safe to store and show: never a token or a signed URL. */
export function sanitizeError(e: unknown): string {
  const raw = e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
  return String(raw ?? "error")
    .replace(/access_token=[^&\s"']+/gi, "access_token=[redacted]")
    .replace(/https?:\/\/\S+/gi, "[url]")
    .replace(/\bIG[A-Za-z0-9_-]{20,}\b/g, "[redacted]")
    .replace(/\b[A-Za-z0-9_-]{60,}\b/g, "[redacted]")
    .slice(0, 300);
}
