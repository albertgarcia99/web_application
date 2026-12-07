import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSupabase, makeChain } = vi.hoisted(() => {
  const makeChain = (result) => {
    const chain = {
      select: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      update: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      order: vi.fn(() => chain),
      range: vi.fn(() => chain),
      single: vi.fn(() => chain),
      then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
    };
    return chain;
  };
  return { mockSupabase: { from: vi.fn(), rpc: vi.fn() }, makeChain };
});

vi.mock('@/lib/customSupabaseClient', () => ({ supabase: mockSupabase }));

import {
  NO_GROUP_LABEL,
  activateMembership,
  assignMembershipGroup,
  createMembershipFromBooking,
  listGroups,
  listNeedsAttention,
  membershipGroupLabel,
  cancelMembership,
  cancelMyMembership,
  canExpireMembership,
  createMembership,
  expireMembership,
  mapMembershipError,
  pauseMembership,
} from '@/lib/memberships';

beforeEach(() => vi.clearAllMocks());

describe('createMembership', () => {
  it('sends the client, group, and monthly price', async () => {
    const chain = makeChain({ data: { id: 'm1', status: 'pending_payment' }, error: null });
    mockSupabase.from.mockReturnValue(chain);
    await createMembership({ clientId: 'c1', groupId: 'g1', monthlyPriceAmount: '200' });
    expect(chain.insert).toHaveBeenCalledWith({
      user_id: 'c1',
      group_id: 'g1',
      monthly_price_amount: '200.00',
      status: 'pending_payment',
    });
  });

  it('refuses a missing group or a non-positive price before the request', async () => {
    await expect(createMembership({ clientId: 'c1', groupId: '', monthlyPriceAmount: 10 })).rejects.toThrow('group');
    await expect(createMembership({ clientId: 'c1', groupId: 'g1', monthlyPriceAmount: 0 })).rejects.toThrow('price');
    expect(mockSupabase.from).not.toHaveBeenCalled();
  });

  it('maps a duplicate live place', () => {
    expect(mapMembershipError({ code: '23505', message: 'memberships_one_live_per_client_group' }).message)
      .toMatch(/live membership/);
  });

  it('maps an inactive group and an RLS denial', () => {
    expect(mapMembershipError({ message: 'group is inactive' }).message).toMatch(/not active/);
    expect(mapMembershipError({ code: '42501', message: 'membership create is not permitted' }).message)
      .toMatch(/cannot change/);
  });
});

describe('lifecycle updates', () => {
  it('activate, pause, and expire send only the status', async () => {
    const chain = makeChain({ data: { id: 'm1' }, error: null });
    mockSupabase.from.mockReturnValue(chain);
    await activateMembership('m1');
    await pauseMembership('m1');
    await expireMembership('m1');
    expect(chain.update).toHaveBeenNthCalledWith(1, { status: 'active' });
    expect(chain.update).toHaveBeenNthCalledWith(2, { status: 'paused' });
    expect(chain.update).toHaveBeenNthCalledWith(3, { status: 'expired' });
  });

  it('cancel and cancelMyMembership send cancelled', async () => {
    const chain = makeChain({ data: { id: 'm1', status: 'cancelled' }, error: null });
    mockSupabase.from.mockReturnValue(chain);
    await cancelMembership('m1');
    await cancelMyMembership('m1');
    expect(chain.update).toHaveBeenCalledWith({ status: 'cancelled' });
    expect(chain.eq).toHaveBeenCalledWith('id', 'm1');
  });

  it('maps an invalid transition', async () => {
    const chain = makeChain({ data: null, error: { message: 'membership transition is not allowed' } });
    mockSupabase.from.mockReturnValue(chain);
    await expect(activateMembership('m1')).rejects.toThrow('not allowed');
  });
});

describe('feature 012: purchase memberships', () => {
  it('labels a missing group as to be assigned', () => {
    expect(membershipGroupLabel(null)).toBe(NO_GROUP_LABEL);
    expect(membershipGroupLabel({ name: 'A', weekday: 1, start_time: '18:00', end_time: '19:00' }, ['Sun', 'Mon']))
      .toBe('A (Mon 18:00–19:00)');
  });

  it('reads the needs-attention list newest first', async () => {
    const chain = makeChain({ data: [{ kind: 'no_group' }], error: null });
    mockSupabase.from.mockReturnValue(chain);
    await expect(listNeedsAttention()).resolves.toEqual([{ kind: 'no_group' }]);
    expect(mockSupabase.from).toHaveBeenCalledWith('membership_needs_attention');
    expect(chain.order).toHaveBeenCalledWith('created_at', { ascending: false });
  });

  it('assigns a group by sending only group_id', async () => {
    const chain = makeChain({ data: { id: 'm1', group_id: 'g1' }, error: null });
    mockSupabase.from.mockReturnValue(chain);
    await assignMembershipGroup('m1', 'g1');
    expect(chain.update).toHaveBeenCalledWith({ group_id: 'g1' });
    expect(chain.eq).toHaveBeenCalledWith('id', 'm1');
    await expect(assignMembershipGroup('m1', '')).rejects.toThrow('group');
  });

  it('creates a membership from a past purchase through the Admin RPC', async () => {
    mockSupabase.rpc.mockResolvedValue({ data: { membership_id: 'm9', status: 'pending_payment' }, error: null });
    await expect(createMembershipFromBooking('b1')).resolves.toMatchObject({ membership_id: 'm9' });
    expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_create_membership_from_booking', { p_booking_id: 'b1' });
  });

  it('turns a refused purchase into a readable error', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: { error: 'already_enrolled' }, error: null });
    await expect(createMembershipFromBooking('b1')).rejects.toThrow('live membership');
    mockSupabase.rpc.mockResolvedValueOnce({ data: { error: 'not_subscription' }, error: null });
    await expect(createMembershipFromBooking('b1')).rejects.toThrow('cannot become');
  });
});

describe('feature 014: groups for memberships', () => {
  it('lists only active adult groups with places', async () => {
    const chain = makeChain({ data: [{ id: 'g1', places_taken: 1, capacity: 4 }], error: null });
    mockSupabase.from.mockReturnValue(chain);
    await listGroups();
    expect(mockSupabase.from).toHaveBeenCalledWith('group_overview');
    expect(chain.eq).toHaveBeenCalledWith('program', 'adults');
    expect(chain.eq).toHaveBeenCalledWith('is_active', true);
  });

  it('maps a full group and a kids group', () => {
    expect(mapMembershipError({ message: 'group is full' }).message).toBe('This group is full.');
    expect(mapMembershipError({ message: 'memberships use adult groups' }).message).toBe('Memberships use adult groups.');
  });
});

describe('expire rule', () => {
  it('lets pending expire and cancelled only after its last day', () => {
    expect(canExpireMembership({ status: 'pending_payment' }, '2026-12-07')).toBe(true);
    expect(canExpireMembership({ status: 'cancelled', cancellation_effective_on: '2026-12-31' }, '2026-12-07')).toBe(false);
    expect(canExpireMembership({ status: 'cancelled', cancellation_effective_on: '2026-12-31' }, '2026-12-31')).toBe(true);
    expect(canExpireMembership({ status: 'cancelled', cancellation_effective_on: null }, '2027-01-05')).toBe(false);
    expect(canExpireMembership({ status: 'active' }, '2027-01-05')).toBe(false);
  });

  it('explains an early expire', () => {
    expect(mapMembershipError({ message: 'membership cannot expire before the effective date' }).message).toMatch(/after its last day/);
  });
});

describe('listGroups', () => {
  it('lists only active adult groups (Kids groups are excluded)', async () => {
    const chain = makeChain({ data: [], error: null });
    mockSupabase.from.mockReturnValue(chain);
    await listGroups();
    expect(chain.eq).toHaveBeenCalledWith('is_active', true);
    expect(chain.eq).toHaveBeenCalledWith('program', 'adults');
  });
});
