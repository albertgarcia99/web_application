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
  COLLECTION_SUBJECT_SELECT,
  FORBIDDEN_COLLECTION_PHRASES,
  DISCOUNT_LINE_TEXT,
  formatDiscountLine,
  listCollectionSubjects,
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

describe('holiday discount breakdown (feature 015)', () => {
  function subjectsQuery(results) {
    const select = vi.fn();
    for (const result of results) {
      select.mockReturnValueOnce({ order: vi.fn(async () => result) });
    }
    mockSupabase.from.mockReturnValue({ select });
    return select;
  }

  it('reads the charge breakdown with each month', async () => {
    const select = subjectsQuery([{ data: [{ id: 's1' }], error: null }]);
    await expect(listCollectionSubjects()).resolves.toEqual([{ id: 's1' }]);
    expect(select).toHaveBeenCalledWith(COLLECTION_SUBJECT_SELECT);
    expect(COLLECTION_SUBJECT_SELECT).toContain(
      'membership_period_intents(id, period_key, claim_kind, amount, status, duplicate_receipt, collection_requests(status), membership_charge_intents(full_amount, discount_amount, missed_sessions, sessions_in_month, missed_dates))',
    );
  });

  it('falls back to the list without the breakdown before migration 0033', async () => {
    const select = subjectsQuery([
      { data: null, error: { message: 'column membership_charge_intents.full_amount does not exist' } },
      { data: [{ id: 's1' }], error: null },
    ]);
    await expect(listCollectionSubjects()).resolves.toEqual([{ id: 's1' }]);
    expect(select).toHaveBeenCalledTimes(2);
    expect(select.mock.calls[1][0]).not.toContain('membership_charge_intents');
  });

  it('formats the discount line and stays empty without a discount', () => {
    const charge = {
      full_amount: '100.00',
      discount_amount: '20.00',
      missed_sessions: 1,
      sessions_in_month: 5,
      missed_dates: ['2027-01-01'],
    };
    expect(formatDiscountLine({ membership_charge_intents: charge }))
      .toBe('CHF 100.00 − CHF 20.00 holiday discount (01.01.2027, 1 of 5 sessions)');
    expect(formatDiscountLine({
      membership_charge_intents: [{
        ...charge,
        missed_dates: ['2027-05-27', '2027-05-06'],
        missed_sessions: 2,
        sessions_in_month: 4,
        discount_amount: 50,
      }],
    })).toBe('CHF 100.00 − CHF 50.00 holiday discount (06.05.2027, 27.05.2027, 2 of 4 sessions)');
    expect(formatDiscountLine({ membership_charge_intents: { ...charge, discount_amount: 0 } })).toBe('');
    expect(formatDiscountLine({ membership_charge_intents: null })).toBe('');
    expect(formatDiscountLine({})).toBe('');
  });

  it('passes the line through a translator with its values', () => {
    const seen = [];
    const line = formatDiscountLine({
      membership_charge_intents: { full_amount: 100, discount_amount: 20, missed_sessions: 1, sessions_in_month: 5, missed_dates: ['2027-01-01'] },
    }, (text, vars) => { seen.push([text, vars]); return 'translated'; });
    expect(line).toBe('translated');
    expect(seen[0][0]).toBe(DISCOUNT_LINE_TEXT);
    expect(seen[0][1]).toEqual({ full: '100.00', discount: '20.00', dates: '01.01.2027, ', missed: 1, sessions: 5 });
  });
});
