import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSupabase } = vi.hoisted(() => ({
  mockSupabase: {
    functions: { invoke: vi.fn() },
    auth: { getSession: vi.fn() },
  },
}));

vi.mock('@/lib/customSupabaseClient', () => ({ supabase: mockSupabase }));

import { adminConnectInstagram, adminInstagramStatus, fetchInstagramFeed } from './instagramFeed';

const post = (n) => ({
  id: String(n),
  type: 'IMAGE',
  image_url: `https://cdn.example/${n}.jpg`,
  permalink: `https://www.instagram.com/p/${n}/`,
});

describe('fetchInstagramFeed', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns the posts', async () => {
    mockSupabase.functions.invoke.mockResolvedValue({ data: { posts: [post(1), post(2)] }, error: null });
    await expect(fetchInstagramFeed()).resolves.toEqual([post(1), post(2)]);
    expect(mockSupabase.functions.invoke).toHaveBeenCalledWith('instagram-feed', { body: { action: 'feed' } });
  });

  it('returns [] when the function fails or does not exist yet', async () => {
    mockSupabase.functions.invoke.mockResolvedValue({ data: null, error: new Error('404') });
    await expect(fetchInstagramFeed()).resolves.toEqual([]);
    mockSupabase.functions.invoke.mockRejectedValue(new Error('network'));
    await expect(fetchInstagramFeed()).resolves.toEqual([]);
  });

  it('drops posts with unsafe links and keeps at most 4', async () => {
    const bad = { ...post(9), permalink: 'javascript:alert(1)' };
    mockSupabase.functions.invoke.mockResolvedValue({
      data: { posts: [bad, post(1), post(2), post(3), post(4), post(5)] },
      error: null,
    });
    const posts = await fetchInstagramFeed();
    expect(posts.map((p) => p.id)).toEqual(['1', '2', '3', '4']);
  });
});

describe('admin actions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sends the session token and returns the status', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({ data: { session: { access_token: 'jwt' } } });
    mockSupabase.functions.invoke.mockResolvedValue({ data: { status: 'connected' }, error: null });
    await expect(adminInstagramStatus()).resolves.toEqual({ status: 'connected' });
    expect(mockSupabase.functions.invoke).toHaveBeenCalledWith('instagram-feed', {
      headers: { Authorization: 'Bearer jwt' },
      body: { action: 'status' },
    });
  });

  it('turns the function error into its code', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({ data: { session: { access_token: 'jwt' } } });
    mockSupabase.functions.invoke.mockResolvedValue({
      data: null,
      error: { message: 'x', context: { json: async () => ({ error: 'invalid_token' }) } },
    });
    await expect(adminConnectInstagram('  abc  ')).rejects.toThrow('invalid_token');
    expect(mockSupabase.functions.invoke.mock.calls[0][1].body).toEqual({ action: 'connect', token: 'abc' });
  });
});
