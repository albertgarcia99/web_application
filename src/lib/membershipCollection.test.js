import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSupabase } = vi.hoisted(() => ({
  mockSupabase: {
    auth: { getSession: vi.fn(async () => ({ data: { session: { access_token: 'token' } } })) },
    from: vi.fn(),
    functions: { invoke: vi.fn(async () => ({ data: { method: 'qr_invoice' }, error: null })) },
  },
}));

vi.mock('@/lib/customSupabaseClient', () => ({ supabase: mockSupabase }));

import {
  COLLECTION_COPY,
  FORBIDDEN_COLLECTION_PHRASES,
  listInvoiceNotices,
  noticeLabel,
  summarizeNotices,
  requestNewMandate,
  setCollectionMethod,
} from '@/lib/membershipCollection';

beforeEach(() => vi.clearAllMocks());

describe('membership collection copy', () => {
  it('does not use forbidden phrases', () => {
    const copy = Object.values(COLLECTION_COPY).join(' ');
    for (const phrase of FORBIDDEN_COLLECTION_PHRASES) {
      expect(copy).not.toContain(phrase);
    }
  });

  it('posts the collection method and a new mandate request', async () => {
    await setCollectionMethod('subject-1', 'qr_invoice');
    await requestNewMandate('subject-1');
    expect(mockSupabase.functions.invoke).toHaveBeenNthCalledWith(
      1,
      'membership-set-collection-method',
      expect.objectContaining({ body: { subject_id: 'subject-1', method: 'qr_invoice' } }),
    );
    expect(mockSupabase.functions.invoke).toHaveBeenNthCalledWith(
      2,
      'membership-request-mandate',
      expect.objectContaining({ body: { subject_id: 'subject-1' } }),
    );
  });
});

describe('membership invoice notices', () => {
  it('summarizes sent and failed notices per claim', () => {
    const summary = summarizeNotices([
      { intent_id: 'i1', kind: 'invoice_email', status: 'sent', sent_at: '2026-12-01T05:10:00Z' },
      { intent_id: 'i1', kind: 'reminder', status: 'sent', sent_at: '2026-12-20T07:05:00Z' },
      { intent_id: 'i2', kind: 'invoice_email', status: 'failed', sent_at: null },
    ]);
    expect(noticeLabel(summary.i1)).toBe('invoice emailed 01.12.2026, 06:10 · reminder sent 20.12.2026, 08:05');
    expect(noticeLabel(summary.i2)).toBe('invoice email not delivered');
    expect(noticeLabel(undefined)).toBe('');
  });

  it('returns no notices when the table cannot be read', async () => {
    mockSupabase.from.mockReturnValue({ select: vi.fn(async () => ({ data: null, error: { message: 'missing' } })) });
    await expect(listInvoiceNotices()).resolves.toEqual([]);
    expect(mockSupabase.from).toHaveBeenCalledWith('membership_invoice_notices');
  });
});
