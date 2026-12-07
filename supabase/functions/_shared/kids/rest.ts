/**
 * Small PostgREST/Auth/Storage client with the service role, shared by the Kids
 * Edge Functions. Every caller check happens before these calls (constitution IV).
 */

export class RestError extends Error {
  override readonly name = 'RestError';
  constructor(message: string, readonly status: number, readonly body: string) {
    super(message);
  }
  /** The error code raised by a Kids SQL function (RAISE EXCEPTION '<code>'). */
  get code(): string {
    try {
      const parsed = JSON.parse(this.body) as { message?: string };
      return parsed.message ?? 'unknown';
    } catch {
      return 'unknown';
    }
  }
}

export interface KidsDb {
  select<T = Record<string, unknown>>(table: string, query: string): Promise<T[]>;
  insert<T = Record<string, unknown>>(table: string, row: Record<string, unknown> | Record<string, unknown>[]): Promise<T[]>;
  update<T = Record<string, unknown>>(table: string, query: string, patch: Record<string, unknown>): Promise<T[]>;
  remove(table: string, query: string): Promise<void>;
  rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T>;
  upload(bucket: string, path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  download(bucket: string, path: string): Promise<Uint8Array>;
  signedUrl(bucket: string, path: string, expiresIn: number): Promise<string>;
  getUserId(token: string): Promise<string | null>;
}

export function createKidsDb(url: string, serviceKey: string, fetchFn: typeof fetch = fetch): KidsDb {
  const base = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
  };
  const jsonHeaders = { ...base, 'Content-Type': 'application/json', Prefer: 'return=representation' };

  async function check(res: Response, what: string): Promise<Response> {
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new RestError(`${what} failed: ${res.status}`, res.status, body);
    }
    return res;
  }

  return {
    async select(table, query) {
      const res = await check(await fetchFn(`${url}/rest/v1/${table}?${query}`, { headers: base }), `select ${table}`);
      return await res.json();
    },
    async insert(table, row) {
      const res = await check(
        await fetchFn(`${url}/rest/v1/${table}`, { method: 'POST', headers: jsonHeaders, body: JSON.stringify(row) }),
        `insert ${table}`,
      );
      return await res.json();
    },
    async update(table, query, patch) {
      const res = await check(
        await fetchFn(`${url}/rest/v1/${table}?${query}`, { method: 'PATCH', headers: jsonHeaders, body: JSON.stringify(patch) }),
        `update ${table}`,
      );
      return await res.json();
    },
    async remove(table, query) {
      await check(await fetchFn(`${url}/rest/v1/${table}?${query}`, { method: 'DELETE', headers: base }), `delete ${table}`);
    },
    async rpc(fn, args) {
      const res = await check(
        await fetchFn(`${url}/rest/v1/rpc/${fn}`, {
          method: 'POST',
          headers: { ...base, 'Content-Type': 'application/json' },
          body: JSON.stringify(args),
        }),
        `rpc ${fn}`,
      );
      const text = await res.text();
      return (text ? JSON.parse(text) : null) as never;
    },
    async upload(bucket, path, bytes, contentType) {
      await check(
        await fetchFn(`${url}/storage/v1/object/${bucket}/${path}`, {
          method: 'POST',
          headers: { ...base, 'Content-Type': contentType, 'x-upsert': 'true' },
          body: new Blob([bytes as BlobPart], { type: contentType }),
        }),
        `upload ${bucket}`,
      );
    },
    async download(bucket, path) {
      const res = await check(
        await fetchFn(`${url}/storage/v1/object/${bucket}/${path}`, { headers: base }),
        `download ${bucket}`,
      );
      return new Uint8Array(await res.arrayBuffer());
    },
    async signedUrl(bucket, path, expiresIn) {
      const res = await check(
        await fetchFn(`${url}/storage/v1/object/sign/${bucket}/${path}`, {
          method: 'POST',
          headers: { ...base, 'Content-Type': 'application/json' },
          body: JSON.stringify({ expiresIn }),
        }),
        `sign ${bucket}`,
      );
      const body = (await res.json()) as { signedURL?: string; signedUrl?: string };
      const rel = body.signedURL ?? body.signedUrl ?? '';
      return rel.startsWith('http') ? rel : `${url}/storage/v1${rel}`;
    },
    async getUserId(token) {
      if (!token) return null;
      const res = await fetchFn(`${url}/auth/v1/user`, { headers: { apikey: serviceKey, Authorization: `Bearer ${token}` } });
      if (!res.ok) return null;
      const user = (await res.json()) as { id?: string };
      return user.id ?? null;
    },
  };
}

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-scheduler-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

export function errorResponse(error: string, status: number, message?: string, extra?: Record<string, unknown>): Response {
  return json({ error, message: message ?? error, ...(extra ?? {}) }, status);
}

export function bearer(req: Request): string {
  return (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
}

/** Only uuids go into PostgREST filters. */
export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}
