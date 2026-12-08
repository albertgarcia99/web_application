import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSupabase, makeChain } = vi.hoisted(() => {
  const makeChain = (result) => {
    const chain = {
      select: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      order: vi.fn(() => chain),
      then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
    };
    return chain;
  };
  return { mockSupabase: { from: vi.fn() }, makeChain };
});

vi.mock('@/lib/customSupabaseClient', () => ({ supabase: mockSupabase }));

import {
  LOCKED_MESSAGE,
  deleteNoClassDay,
  formatRange,
  formatSwissDate,
  friendlyError,
  isMonthLocked,
  listNoClassDays,
  saveNoClassDay,
  validateNoClassDay,
} from '@/lib/adultNoClassDays';

beforeEach(() => vi.clearAllMocks());

describe('reading and writing', () => {
  it('lists the days in date order', async () => {
    const chain = makeChain({ data: [{ id: 'd1' }], error: null });
    mockSupabase.from.mockReturnValue(chain);
    await expect(listNoClassDays()).resolves.toEqual([{ id: 'd1' }]);
    expect(mockSupabase.from).toHaveBeenCalledWith('adult_no_class_days');
    expect(chain.select).toHaveBeenCalledWith('id, starts_on, ends_on, reason, note');
    expect(chain.order).toHaveBeenCalledWith('starts_on', { ascending: true });
  });

  it('adds a day, with the end defaulting to the start and an empty note as null', async () => {
    const chain = makeChain({ error: null });
    mockSupabase.from.mockReturnValue(chain);
    await saveNoClassDay({ starts_on: '2027-02-24', ends_on: '', reason: 'academy_holiday', note: '  ' });
    expect(chain.insert).toHaveBeenCalledWith({
      starts_on: '2027-02-24',
      ends_on: '2027-02-24',
      reason: 'academy_holiday',
      note: null,
    });
    expect(chain.update).not.toHaveBeenCalled();
  });

  it('edits a day by id and trims the note', async () => {
    const chain = makeChain({ error: null });
    mockSupabase.from.mockReturnValue(chain);
    await saveNoClassDay({ id: 'd1', starts_on: '2027-07-12', ends_on: '2027-07-23', reason: 'academy_holiday', note: ' Summer ' });
    expect(chain.update).toHaveBeenCalledWith({
      starts_on: '2027-07-12',
      ends_on: '2027-07-23',
      reason: 'academy_holiday',
      note: 'Summer',
    });
    expect(chain.eq).toHaveBeenCalledWith('id', 'd1');
  });

  it('deletes by id and turns the lock error into plain words', async () => {
    const chain = makeChain({ error: { message: 'month_already_invoiced', code: 'P0001' } });
    mockSupabase.from.mockReturnValue(chain);
    await expect(deleteNoClassDay('d1')).rejects.toThrow(LOCKED_MESSAGE);
    expect(chain.delete).toHaveBeenCalled();
    expect(chain.eq).toHaveBeenCalledWith('id', 'd1');
  });
});

describe('lock', () => {
  it('locks the current Zurich month and earlier', () => {
    const now = new Date('2026-12-08T12:00:00Z');
    expect(isMonthLocked('2026-12-15', now)).toBe(true);
    expect(isMonthLocked('2026-11-30', now)).toBe(true);
    expect(isMonthLocked('2027-01-01', now)).toBe(false);
  });

  it('uses Zurich time: 23:30 UTC on 31 December is already January', () => {
    expect(isMonthLocked('2027-01-01', new Date('2026-12-31T23:30:00Z'))).toBe(true);
    expect(isMonthLocked('2027-01-01', new Date('2026-12-31T22:30:00Z'))).toBe(false);
  });
});

describe('validation and copy', () => {
  it('rejects missing, reversed, too long ranges, bad reasons and long notes', () => {
    expect(validateNoClassDay({ starts_on: '', reason: 'other' })).toBe('Choose a date.');
    expect(validateNoClassDay({ starts_on: '2027-03-02', ends_on: '2027-03-01', reason: 'other' }))
      .toMatch(/end date/);
    expect(validateNoClassDay({ starts_on: '2027-01-01', ends_on: '2027-06-01', reason: 'other' }))
      .toMatch(/at most/);
    expect(validateNoClassDay({ starts_on: '2027-01-01', reason: 'x' })).toBe('Choose a reason.');
    expect(validateNoClassDay({ starts_on: '2027-01-01', reason: 'other', note: 'a'.repeat(201) }))
      .toMatch(/200/);
    expect(validateNoClassDay({ starts_on: '2027-01-01', ends_on: '2027-04-03', reason: 'public_holiday' })).toBe('');
  });

  it('maps errors to plain words', () => {
    expect(friendlyError({ message: 'month_already_invoiced' })).toBe(LOCKED_MESSAGE);
    expect(friendlyError({ code: '42501', message: 'new row violates row-level security policy' }))
      .toBe('Only an Admin can change no-class days.');
    expect(friendlyError(new Error('boom'))).toBe('boom');
  });

  it('formats Swiss dates with the weekday', () => {
    expect(formatSwissDate('2027-01-01')).toBe('Fri 01.01.2027');
    expect(formatRange({ starts_on: '2027-01-01', ends_on: '2027-01-01' })).toBe('Fri 01.01.2027');
    expect(formatRange({ starts_on: '2027-07-12', ends_on: '2027-07-23' })).toBe('Mon 12.07.2027 – Fri 23.07.2027');
  });

  it('translates the weekday when given a translator', () => {
    const es = { Fri: 'Vie', Mon: 'Lun' };
    expect(formatRange({ starts_on: '2027-07-12', ends_on: '2027-07-16' }, (text) => es[text] ?? text))
      .toBe('Lun 12.07.2027 – Vie 16.07.2027');
  });
});
