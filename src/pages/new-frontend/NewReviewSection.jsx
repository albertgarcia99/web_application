import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import {
  authorStatusLabel,
  getMyReview,
  REVIEW_LIMITS,
  REVIEW_MESSAGES,
  saveMyReview,
  validateReview,
} from '@/lib/siteReviews';
import { useTx } from './newLanguage';

// «Your review» in /new/profile (spec: 016-home-instagram-reviews, US2).
// One review per account. It can be edited while it is pending; once the
// academy has decided, it is read only.

const fullName = (profile) =>
  [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim() || profile?.full_name || '';

const NewReviewSection = ({ profile }) => {
  const tx = useTx();
  const { user } = useAuth();
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const prefilled = useRef(false);

  useEffect(() => {
    if (!user?.id) return undefined;
    let cancelled = false;
    getMyReview(user.id)
      .then((mine) => {
        if (cancelled) return;
        setReview(mine);
        if (mine) {
          setRating(mine.rating);
          setBody(mine.body);
          setDisplayName(mine.display_name);
        }
      })
      .catch(() => { if (!cancelled) setUnavailable(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [user?.id]);

  useEffect(() => {
    if (prefilled.current || loading || review || !profile) return;
    prefilled.current = true;
    setDisplayName(fullName(profile).slice(0, REVIEW_LIMITS.displayName));
  }, [profile, review, loading]);

  useEffect(() => {
    if (loading || window.location.hash !== '#review') return;
    document.getElementById('review')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [loading]);

  if (!user?.id) return null;

  const editable = !review || review.status === 'pending';

  const submit = async (event) => {
    event.preventDefault();
    setMessage('');
    const found = validateReview({ rating, body, displayName });
    setErrors(found);
    if (found.length) return;
    setSaving(true);
    try {
      const saved = await saveMyReview(user.id, { rating, body, displayName }, review?.id);
      setReview(saved);
      setMessage(REVIEW_MESSAGES.thanks);
    } catch {
      setErrors(['Your review could not be saved. Please try again.']);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section id="review" className="nf-card mt-8" aria-labelledby="review-title">
      <h3 id="review-title">{tx('Your review')}</h3>
      <p>{tx('Tell other families and players how your experience at the academy was.')}</p>
      {loading && <p className="nf-lead">…</p>}
      {!loading && unavailable && <p className="nf-note">{tx('Reviews are not available right now.')}</p>}
      {!loading && !unavailable && (
        <form className="nf-form mt-4" onSubmit={submit} noValidate>
          {review && (
            <p className="nf-note" role="status">
              <b>{tx(authorStatusLabel(review.status))}</b>
              {!editable && <> · {tx('Once it is checked you can no longer edit it.')}</>}
            </p>
          )}
          <fieldset disabled={!editable || saving} className="nf-form">
            <div>
              <span className="block text-[13px] font-bold">{tx('Stars')}</span>
              <div role="radiogroup" aria-label={tx('Stars')} className="flex gap-1 text-3xl leading-none">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={rating === n}
                    aria-label={tx('{n} of 5 stars', { n })}
                    className={`border-0 bg-transparent p-1 cursor-pointer ${n <= rating ? 'text-[#22c55e]' : 'text-gray-300'}`}
                    onClick={() => setRating(n)}
                  >
                    ★
                  </button>
                ))}
              </div>
            </div>
            <label htmlFor="review-body">
              {tx('Your review')}
              <textarea
                id="review-body"
                rows={5}
                maxLength={REVIEW_LIMITS.body}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
              <small className="block text-right opacity-70">{body.length}/{REVIEW_LIMITS.body}</small>
            </label>
            <label htmlFor="review-name">
              {tx('Name to show')}
              <input
                id="review-name"
                type="text"
                maxLength={REVIEW_LIMITS.displayName}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </label>
            {errors.length > 0 && (
              <ul className="nf-note" role="alert">
                {errors.map((key) => <li key={key}>{tx(key)}</li>)}
              </ul>
            )}
            {message && <p className="nf-note" role="status">{tx(message)}</p>}
            {editable && (
              <button type="submit" className="nf-pill border-0" disabled={saving}>
                {saving ? tx('Sending…') : review ? tx('Save changes') : tx('Send')}
              </button>
            )}
          </fieldset>
        </form>
      )}
    </section>
  );
};

export default NewReviewSection;
