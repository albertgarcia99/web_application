import { supabase } from '@/lib/customSupabaseClient';

// Real reviews for the home page of /new (spec: 016-home-instagram-reviews).
// Contract: specs/features/016-home-instagram-reviews/contracts/site-reviews.md
// The database (RLS + triggers in 0034) always stores an author's review as
// 'pending'; only an Admin can publish it.

export const REVIEW_LIMITS = { body: 500, displayName: 60 };

export const REVIEW_STATUSES = ['pending', 'published', 'rejected', 'hidden'];

export const REVIEW_MESSAGES = {
  rating: 'Choose from 1 to 5 stars.',
  body: 'Write your review (up to 500 characters).',
  displayName: 'Write the name to show (up to 60 characters).',
  thanks: 'Thank you! The academy will review it before publishing it.',
};

/** What the author sees for each status. */
export const authorStatusLabel = (status) => {
  if (status === 'pending') return 'Pending review';
  if (status === 'published') return 'Published';
  return 'Not published';
};

/** Returns the message keys of what is missing or wrong; [] when the review can be sent. */
export function validateReview({ rating, body, displayName } = {}) {
  const errors = [];
  const stars = Number(rating);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) errors.push(REVIEW_MESSAGES.rating);
  const text = String(body ?? '').trim();
  if (text.length < 1 || text.length > REVIEW_LIMITS.body) errors.push(REVIEW_MESSAGES.body);
  const name = String(displayName ?? '').trim();
  if (name.length < 1 || name.length > REVIEW_LIMITS.displayName) errors.push(REVIEW_MESSAGES.displayName);
  return errors;
}

/** Published reviews for everyone, newest first. [] on any problem. */
export async function listPublishedReviews(limit = 3) {
  try {
    const { data, error } = await supabase.rpc('list_public_site_reviews', { p_limit: limit });
    if (error || !Array.isArray(data)) return [];
    return data;
  } catch {
    return [];
  }
}

export async function getMyReview(userId) {
  if (!userId) return null;
  const { data, error } = await supabase
    .from('site_reviews')
    .select('id, rating, body, display_name, status, updated_at')
    .eq('author_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data ?? null;
}

/** Inserts or updates the author's own review. Never sends a status. */
export async function saveMyReview(userId, { rating, body, displayName }, existingId) {
  const errors = validateReview({ rating, body, displayName });
  if (errors.length) {
    const err = new Error(errors[0]);
    err.validation = errors;
    throw err;
  }
  const row = {
    rating: Number(rating),
    body: String(body).trim(),
    display_name: String(displayName).trim(),
  };
  const columns = 'id, rating, body, display_name, status, updated_at';
  const query = existingId
    ? supabase.from('site_reviews').update(row).eq('id', existingId).eq('author_id', userId)
    : supabase.from('site_reviews').insert({ ...row, author_id: userId });
  const { data, error } = await query.select(columns).single();
  if (error) throw error;
  return data;
}

/** Admin: every review with the author's name and email, pending first. */
export async function listAllReviewsForAdmin() {
  const { data, error } = await supabase.rpc('site_reviews_admin_list');
  if (error) throw error;
  return data ?? [];
}

/** Admin: approve, reject, hide or publish again. */
export async function setReviewStatus(id, status) {
  if (!REVIEW_STATUSES.includes(status)) throw new Error(`Unknown review status: ${status}`);
  const { data, error } = await supabase
    .from('site_reviews')
    .update({ status })
    .eq('id', id)
    .select('id, status, decided_at')
    .single();
  if (error) throw error;
  return data;
}

/** The buttons the Admin sees for each status. */
export const adminActionsFor = (status) => {
  if (status === 'pending') return [{ label: 'Approve', status: 'published' }, { label: 'Reject', status: 'rejected' }];
  if (status === 'published') return [{ label: 'Hide', status: 'hidden' }];
  return [{ label: 'Publish again', status: 'published' }];
};
