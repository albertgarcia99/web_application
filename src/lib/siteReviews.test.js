import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSupabase, makeChain } = vi.hoisted(() => {
  const makeChain = (result) => {
    const chain = {
      select: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      update: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      single: vi.fn(() => chain),
      maybeSingle: vi.fn(() => chain),
      then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
    };
    return chain;
  };
  return { mockSupabase: { from: vi.fn(), rpc: vi.fn() }, makeChain };
});

vi.mock('@/lib/customSupabaseClient', () => ({ supabase: mockSupabase }));

import {
  adminActionsFor,
  authorStatusLabel,
  getMyReview,
  listAllReviewsForAdmin,
  listPublishedReviews,
  REVIEW_MESSAGES,
  saveMyReview,
  setReviewStatus,
  validateReview,
} from './siteReviews';

const valid = { rating: 5, body: 'Great coaches', displayName: 'Anna' };

describe('validateReview', () => {
  it('accepts a valid review', () => {
    expect(validateReview(valid)).toEqual([]);
    expect(validateReview({ ...valid, rating: 1, body: 'x'.repeat(500), displayName: 'y'.repeat(60) })).toEqual([]);
  });

  it('refuses 0 and 6 stars', () => {
    expect(validateReview({ ...valid, rating: 0 })).toEqual([REVIEW_MESSAGES.rating]);
    expect(validateReview({ ...valid, rating: 6 })).toEqual([REVIEW_MESSAGES.rating]);
    expect(validateReview({ ...valid, rating: 2.5 })).toEqual([REVIEW_MESSAGES.rating]);
  });

  it('refuses empty or too long text and name', () => {
    expect(validateReview({ ...valid, body: '   ' })).toEqual([REVIEW_MESSAGES.body]);
    expect(validateReview({ ...valid, body: 'x'.repeat(501) })).toEqual([REVIEW_MESSAGES.body]);
    expect(validateReview({ ...valid, displayName: '' })).toEqual([REVIEW_MESSAGES.displayName]);
    expect(validateReview({ ...valid, displayName: 'y'.repeat(61) })).toEqual([REVIEW_MESSAGES.displayName]);
    expect(validateReview({})).toHaveLength(3);
  });
});

describe('reviews for everyone', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reads published reviews through the public function', async () => {
    mockSupabase.rpc.mockResolvedValue({ data: [{ id: '1' }], error: null });
    await expect(listPublishedReviews(3)).resolves.toEqual([{ id: '1' }]);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('list_public_site_reviews', { p_limit: 3 });
  });

  it('returns [] on error (for example before the migration exists)', async () => {
    mockSupabase.rpc.mockResolvedValue({ data: null, error: { message: 'missing' } });
    await expect(listPublishedReviews()).resolves.toEqual([]);
    mockSupabase.rpc.mockRejectedValue(new Error('network'));
    await expect(listPublishedReviews()).resolves.toEqual([]);
  });
});

describe('the author', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reads their own review', async () => {
    const chain = makeChain({ data: { id: 'r1', status: 'pending' }, error: null });
    mockSupabase.from.mockReturnValue(chain);
    await expect(getMyReview('u1')).resolves.toEqual({ id: 'r1', status: 'pending' });
    expect(chain.eq).toHaveBeenCalledWith('author_id', 'u1');
  });

  it('inserts a new review without status', async () => {
    const chain = makeChain({ data: { id: 'r1', status: 'pending' }, error: null });
    mockSupabase.from.mockReturnValue(chain);
    await saveMyReview('u1', { rating: 4, body: '  Nice  ', displayName: ' Anna ' });
    const sent = chain.insert.mock.calls[0][0];
    expect(sent).toEqual({ rating: 4, body: 'Nice', display_name: 'Anna', author_id: 'u1' });
    expect(sent).not.toHaveProperty('status');
  });

  it('updates the existing review without status', async () => {
    const chain = makeChain({ data: { id: 'r1' }, error: null });
    mockSupabase.from.mockReturnValue(chain);
    await saveMyReview('u1', valid, 'r1');
    expect(chain.update.mock.calls[0][0]).not.toHaveProperty('status');
    expect(chain.eq).toHaveBeenCalledWith('id', 'r1');
    expect(chain.eq).toHaveBeenCalledWith('author_id', 'u1');
  });

  it('does not call the database when the review is not valid', async () => {
    await expect(saveMyReview('u1', { ...valid, rating: 0 })).rejects.toThrow(REVIEW_MESSAGES.rating);
    expect(mockSupabase.from).not.toHaveBeenCalled();
  });

  it('labels the status for the author', () => {
    expect(authorStatusLabel('pending')).toBe('Pending review');
    expect(authorStatusLabel('published')).toBe('Published');
    expect(authorStatusLabel('rejected')).toBe('Not published');
    expect(authorStatusLabel('hidden')).toBe('Not published');
  });
});

describe('the admin', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists every review through the admin function', async () => {
    mockSupabase.rpc.mockResolvedValue({ data: [{ id: '1', author_email: 'a@b.c' }], error: null });
    await expect(listAllReviewsForAdmin()).resolves.toHaveLength(1);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('site_reviews_admin_list');
  });

  it('sends only the 4 allowed statuses', async () => {
    const chain = makeChain({ data: { id: 'r1', status: 'published' }, error: null });
    mockSupabase.from.mockReturnValue(chain);
    await setReviewStatus('r1', 'published');
    expect(chain.update).toHaveBeenCalledWith({ status: 'published' });
    await expect(setReviewStatus('r1', 'deleted')).rejects.toThrow('Unknown review status');
    expect(mockSupabase.from).toHaveBeenCalledTimes(1);
  });

  it('offers the right buttons for each status', () => {
    expect(adminActionsFor('pending').map((a) => a.status)).toEqual(['published', 'rejected']);
    expect(adminActionsFor('published').map((a) => a.status)).toEqual(['hidden']);
    expect(adminActionsFor('hidden').map((a) => a.status)).toEqual(['published']);
    expect(adminActionsFor('rejected').map((a) => a.status)).toEqual(['published']);
  });
});
