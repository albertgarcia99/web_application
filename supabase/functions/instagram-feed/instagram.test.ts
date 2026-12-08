import {
  assertEquals,
  assertFalse,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  decodeStoredToken,
  encodeStoredToken,
  expiresAtFrom,
  isAuthError,
  isCacheFresh,
  isWithinFallback,
  mapMedia,
  pickInstagramAccount,
  sanitizeError,
  shouldRefreshToken,
} from "./instagram.ts";

const link = (code: string) => `https://www.instagram.com/p/${code}/`;

Deno.test("mapMedia: a Reel uses its cover, a photo its image", () => {
  const posts = mapMedia([
    {
      id: "1",
      media_type: "VIDEO",
      media_product_type: "REELS",
      media_url: "https://cdn.example/video.mp4",
      thumbnail_url: "https://cdn.example/cover.jpg",
      permalink: "https://www.instagram.com/reel/abc/",
      timestamp: "2026-12-01T18:00:00+0000",
    },
    {
      id: "2",
      media_type: "IMAGE",
      media_url: "https://cdn.example/photo.jpg",
      permalink: link("b"),
    },
  ]);
  assertEquals(posts.length, 2);
  assertEquals(posts[0].type, "REELS");
  assertEquals(posts[0].image_url, "https://cdn.example/cover.jpg");
  assertEquals(posts[1].type, "IMAGE");
  assertEquals(posts[1].image_url, "https://cdn.example/photo.jpg");
  assertEquals(posts[1].timestamp, null);
});

Deno.test("mapMedia: a carousel uses its first image (media_url)", () => {
  const [post] = mapMedia([
    {
      id: "3",
      media_type: "CAROUSEL_ALBUM",
      media_url: "https://cdn.example/first.jpg",
      permalink: link("c"),
    },
  ]);
  assertEquals(post.type, "CAROUSEL_ALBUM");
  assertEquals(post.image_url, "https://cdn.example/first.jpg");
});

Deno.test("mapMedia: drops posts without a link or image, keeps at most 4", () => {
  const items = [
    { id: "x", media_type: "IMAGE", media_url: "https://cdn.example/a.jpg" },
    { id: "y", media_type: "VIDEO", media_url: "https://cdn.example/v.mp4", permalink: link("y") },
    { id: "z", media_type: "IMAGE", media_url: "javascript:alert(1)", permalink: link("z") },
    {
      id: "w",
      media_type: "IMAGE",
      media_url: "https://cdn.example/w.jpg",
      permalink: "https://evil.example/p/",
    },
    ...[1, 2, 3, 4, 5].map((n) => ({
      id: String(n),
      media_type: "IMAGE",
      media_url: `https://cdn.example/${n}.jpg`,
      permalink: link(String(n)),
    })),
  ];
  const posts = mapMedia(items);
  assertEquals(posts.map((p) => p.id), ["1", "2", "3", "4"]);
  assertEquals(mapMedia(null), []);
  assertEquals(mapMedia({ data: [] }), []);
});

Deno.test("isCacheFresh: 54 minutes yes, 56 minutes no", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  assertEquals(isCacheFresh("2026-12-08T11:06:00Z", now), true);
  assertEquals(isCacheFresh("2026-12-08T11:04:00Z", now), false);
  assertEquals(isCacheFresh(null, now), false);
});

Deno.test("isWithinFallback: 23 hours yes, 25 hours no", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  assertEquals(isWithinFallback("2026-12-07T13:00:00Z", now), true);
  assertEquals(isWithinFallback("2026-12-07T11:00:00Z", now), false);
});

Deno.test("shouldRefreshToken: needs 24 h of age and fewer than 20 days left", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  // 10 days left, refreshed 2 days ago -> refresh.
  assertEquals(shouldRefreshToken("2026-12-06T12:00:00Z", "2026-12-18T12:00:00Z", now), true);
  // 10 days left but refreshed 23 h ago -> wait.
  assertEquals(shouldRefreshToken("2026-12-07T13:00:00Z", "2026-12-18T12:00:00Z", now), false);
  // Exactly 24 h old, 19 days left -> refresh.
  assertEquals(shouldRefreshToken("2026-12-07T12:00:00Z", "2026-12-27T11:00:00Z", now), true);
  // 21 days left -> wait.
  assertEquals(shouldRefreshToken("2026-11-01T12:00:00Z", "2026-12-29T12:00:00Z", now), false);
  assertEquals(shouldRefreshToken(null, "2026-12-18T12:00:00Z", now), false);
});

Deno.test("expiresAtFrom: uses expires_in, or 60 days", () => {
  const now = new Date("2026-12-08T00:00:00Z");
  assertEquals(expiresAtFrom(now, 3600), "2026-12-08T01:00:00.000Z");
  assertEquals(expiresAtFrom(now), "2027-02-06T00:00:00.000Z");
});

Deno.test("isAuthError: code 190 or OAuthException", () => {
  assertEquals(isAuthError({ error: { code: 190 } }), true);
  assertEquals(isAuthError({ error: { type: "OAuthException", code: 4 } }), true);
  assertFalse(isAuthError({ error: { code: 2, type: "ServerError" } }));
  assertFalse(isAuthError(null));
});

Deno.test("sanitizeError: never keeps a token or a URL", () => {
  const token = "IGQWRPa1ZAabcdefghijklmnopqrstuvwxyz0123456789";
  const out = sanitizeError(
    new Error(
      `GET https://graph.instagram.com/me/media?access_token=${token} failed; token ${token}`,
    ),
  );
  assertFalse(out.includes(token));
  assertFalse(out.includes("graph.instagram.com"));
  assertStringIncludes(sanitizeError("access_token=secret123&x=1"), "access_token=[redacted]");
  assertFalse(sanitizeError("access_token=secret123&x=1").includes("secret123"));
});

Deno.test("stored token: Instagram tokens stay as they are, Meta tokens carry the account id", () => {
  assertEquals(decodeStoredToken("IGQabc"), { kind: "instagram", token: "IGQabc" });
  const fb = encodeStoredToken({ kind: "facebook", token: "EAAx:y", igUserId: "1784" });
  assertEquals(fb, "fb:1784:EAAx:y");
  assertEquals(decodeStoredToken(fb), { kind: "facebook", token: "EAAx:y", igUserId: "1784" });
});

Deno.test("pickInstagramAccount: the first page with an Instagram account", () => {
  assertEquals(
    pickInstagramAccount({
      data: [
        { id: "1", name: "Other page" },
        {
          id: "2",
          instagram_business_account: { id: "17841400000", username: "agc.padelacademy" },
        },
      ],
    }),
    { id: "17841400000", username: "agc.padelacademy" },
  );
  assertEquals(pickInstagramAccount({ data: [{ id: "1" }] }), null);
  assertEquals(pickInstagramAccount(null), null);
});
