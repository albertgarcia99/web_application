import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSupabase, makeChain } = vi.hoisted(() => {
  const makeChain = (result) => {
    const chain = {
      select: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      update: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      order: vi.fn(() => chain),
      single: vi.fn(() => chain),
      then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
    };
    return chain;
  };
  return { mockSupabase: { from: vi.fn(), rpc: vi.fn() }, makeChain };
});

vi.mock('@/lib/customSupabaseClient', () => ({ supabase: mockSupabase }));

import {
  ageText,
  groupDisplayName,
  groupPayload,
  listGroupOverview,
  listPublicKidsGroups,
  mapGroupError,
  placesText,
  saveGroup,
  setGroupActive,
  splitAndSortGroups,
} from '@/lib/groups';

beforeEach(() => vi.clearAllMocks());

describe('names and labels', () => {
  it('builds the name like the database', () => {
    expect(groupDisplayName({ weekday: 1, start_time: '18:00:00', end_time: '19:30:00', location: 'Villmergen' }))
      .toBe('Lunes 18:00–19:30 Villmergen');
    expect(groupDisplayName({ weekday: 3, start_time: '14:00', end_time: '15:00', location: 'Villmergen', label: '4–6 años' }))
      .toBe('Miércoles 14:00–15:00 Villmergen 4–6 años');
  });

  it('shows places and ages', () => {
    expect(placesText({ places_taken: 3, capacity: 4 })).toBe('3 / 4');
    expect(placesText({ places_taken: 0, capacity: null })).toBe('0 / —');
    expect(ageText({ min_age: 11, max_age: null })).toBe('11+ years');
    expect(ageText({ min_age: 6, max_age: 8 })).toBe('6–8 years');
    expect(ageText({})).toBe('');
  });

  it('splits adults and kids, Monday first, then by time', () => {
    const rows = [
      { id: 'sun', program: 'adults', weekday: 0, start_time: '07:00' },
      { id: 'mon2', program: 'adults', weekday: 1, start_time: '19:30' },
      { id: 'mon1', program: 'adults', weekday: 1, start_time: '18:00' },
      { id: 'kid', program: 'kids', weekday: 3, start_time: '14:00' },
    ];
    const { adults, kids } = splitAndSortGroups(rows);
    expect(adults.map((g) => g.id)).toEqual(['mon1', 'mon2', 'sun']);
    expect(kids.map((g) => g.id)).toEqual(['kid']);
  });
});

describe('saving', () => {
  it('never sends ages for adults and trims the label', () => {
    expect(groupPayload({ program: 'adults', weekday: '1', start_time: '18:00', end_time: '19:30', capacity: '4', label: '  ', min_age: '5' }))
      .toEqual({ program: 'adults', location_id: null, weekday: 1, start_time: '18:00', end_time: '19:30', capacity: 4, label: null, min_age: null, max_age: null });
    expect(groupPayload({ program: 'kids', weekday: 3, start_time: '16:00', end_time: '17:30', capacity: '', label: '11+ A', min_age: '11', max_age: '' }))
      .toMatchObject({ program: 'kids', capacity: null, label: '11+ A', min_age: 11, max_age: null });
  });

  it('inserts a new group and updates an existing one by id', async () => {
    const chain = makeChain({ data: { id: 'g1', name: 'Lunes 18:00–19:30 Villmergen' }, error: null });
    mockSupabase.from.mockReturnValue(chain);
    await saveGroup({ program: 'adults', weekday: 1, start_time: '18:00', end_time: '19:30', capacity: 4 });
    expect(chain.insert).toHaveBeenCalledWith(expect.objectContaining({ weekday: 1, capacity: 4, name: 'pending' }));
    await saveGroup({ id: 'g1', program: 'adults', weekday: 1, start_time: '18:00', end_time: '20:00', capacity: 4 });
    expect(chain.update).toHaveBeenCalledWith(expect.not.objectContaining({ name: expect.anything() }));
    expect(chain.eq).toHaveBeenCalledWith('id', 'g1');
  });

  it('refuses an end before the start without a request', async () => {
    await expect(saveGroup({ weekday: 1, start_time: '19:00', end_time: '18:00' })).rejects.toThrow('after start');
    expect(mockSupabase.from).not.toHaveBeenCalled();
  });

  it('deactivates by sending only is_active', async () => {
    const chain = makeChain({ data: { id: 'g1', is_active: false }, error: null });
    mockSupabase.from.mockReturnValue(chain);
    await setGroupActive('g1', false);
    expect(chain.update).toHaveBeenCalledWith({ is_active: false });
  });
});

describe('errors', () => {
  it('maps database messages to readable ones', () => {
    expect(mapGroupError({ message: 'group has live memberships (3)' }).message).toBe('This group has 3 live memberships. Move or end them first.');
    expect(mapGroupError({ message: 'group capacity is below places taken (2)' }).message).toBe('Maximum places cannot be below the 2 places taken.');
    expect(mapGroupError({ code: '23505', message: 'duplicate key value violates unique constraint "groups_one_active_slot"' }).message)
      .toMatch(/already exists/);
    expect(mapGroupError({ message: 'group ages are only for kids' }).message).toMatch(/only to kids/);
    expect(mapGroupError({ code: '42501', message: 'new row violates row-level security policy' }).message).toBe('You cannot change groups.');
  });
});

describe('reading', () => {
  it('reads the overview ordered by day and time', async () => {
    const chain = makeChain({ data: [{ id: 'g1' }], error: null });
    mockSupabase.from.mockReturnValue(chain);
    await expect(listGroupOverview()).resolves.toEqual([{ id: 'g1' }]);
    expect(mockSupabase.from).toHaveBeenCalledWith('group_overview');
  });

  it('reads public kids groups for an age', async () => {
    mockSupabase.rpc.mockResolvedValue({ data: [{ id: 'k1' }], error: null });
    await listPublicKidsGroups(7);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('list_public_kids_groups', { p_age: 7 });
    await listPublicKidsGroups('');
    expect(mockSupabase.rpc).toHaveBeenLastCalledWith('list_public_kids_groups', { p_age: null });
  });
});
