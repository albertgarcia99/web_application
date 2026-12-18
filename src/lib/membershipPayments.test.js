import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/customSupabaseClient', () => ({ supabase: {} }));

import { defaultMonth, paymentMonths, paymentRows, paymentState, paymentTotals } from './membershipPayments';

const SUBJECTS = [
  { id: 's1', display_label: 'Ana · Tuesday 19:00', membership_period_intents: [
    { id: 'i1', period_key: '2026-12', claim_kind: 'month', amount: '120.00', status: 'invoiced' },
    { id: 'i2', period_key: '2026-11', claim_kind: 'month', amount: '120.00', status: 'paid', paid_at: '2026-11-05T10:00:00Z' },
  ] },
  { id: 's2', display_label: 'Ben · Monday 18:00', membership_period_intents: [
    { id: 'i3', period_key: '2026-12', claim_kind: 'month', amount: '100.00', status: 'paid' },
    { id: 'i4', period_key: '2026-11:fee', claim_kind: 'cancel_fee', amount: '10.00', status: 'invoiced' },
  ] },
];

describe('membership payments by month', () => {
  it('lists months newest first', () => {
    expect(paymentMonths(SUBJECTS)).toEqual(['2026-12', '2026-11']);
  });

  it('shows unpaid first, with totals', () => {
    const rows = paymentRows(SUBJECTS, '2026-12');
    expect(rows.map((r) => [r.label, r.state])).toEqual([['Ana · Tuesday 19:00', 'unpaid'], ['Ben · Monday 18:00', 'paid']]);
    expect(paymentTotals(rows)).toEqual({ paid: 100, unpaid: 120, paidCount: 1, unpaidCount: 1 });
  });

  it('puts the 10% surcharge in its month', () => {
    const rows = paymentRows(SUBJECTS, '2026-11');
    expect(rows.find((r) => r.kind === 'fee')).toMatchObject({ amount: 10, state: 'unpaid' });
  });

  it('maps statuses', () => {
    expect(paymentState('pending')).toBe('not_invoiced');
    expect(paymentState('collection_failed')).toBe('unpaid');
    expect(paymentState('reversed')).toBe('reversed');
  });

  it('starts on this month when it has invoices', () => {
    expect(defaultMonth(['2026-12', '2026-11'], new Date('2026-12-18T10:00:00Z'))).toBe('2026-12');
    expect(defaultMonth(['2026-11'], new Date('2026-12-18T10:00:00Z'))).toBe('2026-11');
  });
});
