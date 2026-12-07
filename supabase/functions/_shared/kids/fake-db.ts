/** In-memory KidsDb for Deno tests. Records every call; rpc results are scripted. */

import { type KidsDb, RestError } from './rest.ts';

export interface FakeCall {
  op: string;
  table: string;
  query?: string;
  payload?: unknown;
}

export function fakeDb(opts: {
  users?: Record<string, string>;
  tables?: Record<string, Record<string, unknown>[]>;
  rpc?: Record<string, (args: Record<string, unknown>) => unknown>;
  uploadFails?: boolean;
} = {}): KidsDb & { calls: FakeCall[]; tables: Record<string, Record<string, unknown>[]> } {
  const tables = opts.tables ?? {};
  const calls: FakeCall[] = [];
  const matches = (row: Record<string, unknown>, query: string) => {
    for (const part of query.split('&')) {
      const m = /^([a-z_]+)=eq\.(.*)$/.exec(part);
      if (m && String(row[m[1]]) !== decodeURIComponent(m[2])) return false;
      const n = /^([a-z_]+)=in\.\((.*)\)$/.exec(part);
      if (n && !n[2].split(',').includes(String(row[n[1]]))) return false;
      const z = /^([a-z_]+)=is\.null$/.exec(part);
      if (z && row[z[1]] != null) return false;
    }
    return true;
  };
  let seq = 0;
  return {
    calls,
    tables,
    async select(table, query) {
      calls.push({ op: 'select', table, query });
      return (tables[table] ?? []).filter((r) => matches(r, query)) as never;
    },
    async insert(table, row) {
      calls.push({ op: 'insert', table, payload: row });
      const rows = (Array.isArray(row) ? row : [row]).map((r) => ({ id: r.id ?? `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`, ...r }));
      tables[table] = [...(tables[table] ?? []), ...rows];
      return rows as never;
    },
    async update(table, query, patch) {
      calls.push({ op: 'update', table, query, payload: patch });
      const rows = (tables[table] ?? []).filter((r) => matches(r, query));
      rows.forEach((r) => Object.assign(r, patch));
      return rows as never;
    },
    async remove(table, query) {
      calls.push({ op: 'delete', table, query });
      tables[table] = (tables[table] ?? []).filter((r) => !matches(r, query));
    },
    async rpc(fn, args) {
      calls.push({ op: 'rpc', table: fn, payload: args });
      const impl = opts.rpc?.[fn];
      if (!impl) throw new RestError(`rpc ${fn} not scripted`, 500, '{}');
      return impl(args) as never;
    },
    async upload(bucket, path, bytes) {
      calls.push({ op: 'upload', table: bucket, query: path, payload: bytes.length });
      if (opts.uploadFails) throw new RestError('upload failed', 500, '{}');
    },
    async download(bucket, path) {
      calls.push({ op: 'download', table: bucket, query: path });
      return new Uint8Array([37, 80, 68, 70]);
    },
    async signedUrl(bucket, path) {
      calls.push({ op: 'sign', table: bucket, query: path });
      return `https://example.invalid/${bucket}/${path}?token=t`;
    },
    async getUserId(token) {
      return opts.users?.[token] ?? null;
    },
  };
}

export function sqlError(code: string): RestError {
  return new RestError('rpc failed: 400', 400, JSON.stringify({ code: 'P0001', message: code }));
}

export const ADMIN = '11111111-1111-4111-8111-111111111111';
export const PARENT = '22222222-2222-4222-8222-222222222222';
export const OTHER_PARENT = '33333333-3333-4333-8333-333333333333';

export function post(body: unknown, token = 'admin-token'): Request {
  return new Request('http://local/fn', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
