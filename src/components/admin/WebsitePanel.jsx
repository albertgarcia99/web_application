import { useCallback, useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { useTx } from '@/pages/new-frontend/newLanguage';
import { adminConnectInstagram, adminDisconnectInstagram, adminInstagramStatus } from '@/lib/instagramFeed';
import { adminActionsFor, listAllReviewsForAdmin, setReviewStatus } from '@/lib/siteReviews';

// Admin → «Website» (spec: 016-home-instagram-reviews): the Instagram
// connection of the home page and the moderation of reviews.

const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');

const BADGE = {
  connected: 'bg-green-500/15 text-green-700 border-green-500/40',
  requires_reauth: 'bg-red-500/15 text-red-700 border-red-500/40',
  not_connected: 'bg-gray-500/15 text-gray-600 border-gray-500/40',
  pending: 'bg-yellow-500/15 text-yellow-800 border-yellow-500/40',
  published: 'bg-green-500/15 text-green-700 border-green-500/40',
  rejected: 'bg-red-500/15 text-red-700 border-red-500/40',
  hidden: 'bg-gray-500/15 text-gray-600 border-gray-500/40',
};

const Badge = ({ kind, children }) => (
  <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${BADGE[kind] ?? BADGE.not_connected}`}>
    {children}
  </span>
);

const REVIEW_STATUS_LABEL = {
  pending: 'Pending review',
  published: 'Published',
  rejected: 'Rejected',
  hidden: 'Hidden',
};

const InstagramBlock = () => {
  const tx = useTx();
  const { toast } = useToast();
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setState(await adminInstagramStatus());
    } catch {
      setState(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const connect = async (event) => {
    event.preventDefault();
    const value = token;
    setToken('');
    if (!value.trim()) return;
    setBusy(true);
    try {
      setState(await adminConnectInstagram(value));
    } catch (err) {
      toast({
        title: tx('Error'),
        description: err.message === 'invalid_token'
          ? tx('The token is not valid. Generate a new one and try again.')
          : tx('Instagram is not available right now.'),
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    if (!window.confirm(tx('Disconnect Instagram? The home page will show only the link.'))) return;
    setBusy(true);
    try {
      setState(await adminDisconnectInstagram());
    } catch {
      toast({ title: tx('Error'), description: tx('Instagram is not available right now.'), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const status = state?.status ?? 'not_connected';
  const label = status === 'connected'
    ? tx('Connected as @{username}', { username: state?.username ?? '' })
    : status === 'requires_reauth' ? tx('Needs reconnecting') : tx('Not connected');

  return (
    <Card>
      <CardHeader>
        <CardTitle>Instagram</CardTitle>
        <CardDescription>
          {loading ? '…' : <Badge kind={status}>{label}</Badge>}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!loading && !state && <p className="text-sm">{tx('Instagram is not available right now.')}</p>}
        {state?.status === 'connected' && (
          <ul className="text-sm space-y-1">
            {state.token_expires_at && <li>{tx('Token expires on {date}', { date: formatDate(state.token_expires_at) })}</li>}
            <li>{tx('Last update {date}', { date: formatDate(state.last_ok_at) })}</li>
            <li>{tx('Posts shown: {n}', { n: state.post_count ?? 0 })}</li>
          </ul>
        )}
        {state && (
          <form className="flex flex-wrap gap-2 items-end" onSubmit={connect} autoComplete="off">
            <label className="flex-1 min-w-[240px] text-sm font-medium">
              {tx('Paste the Instagram token')}
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                className="mt-1 w-full rounded-md border px-3 py-2"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                disabled={busy}
              />
            </label>
            <Button type="submit" disabled={busy || !token.trim()}>
              {busy ? tx('Connecting…') : tx('Connect')}
            </Button>
            {status !== 'not_connected' && (
              <Button type="button" variant="outline" disabled={busy} onClick={disconnect}>{tx('Disconnect')}</Button>
            )}
          </form>
        )}
        {state && <p className="text-xs opacity-70">{tx('The token goes straight to the server and is never shown again.')}</p>}
      </CardContent>
    </Card>
  );
};

const ReviewsBlock = () => {
  const tx = useTx();
  const { toast } = useToast();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setReviews(await listAllReviewsForAdmin());
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const change = async (id, status) => {
    setBusyId(id);
    try {
      await setReviewStatus(id, status);
      toast({ title: tx('Review updated') });
      await load();
    } catch (err) {
      toast({ title: tx('Error'), description: err.message, variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tx('Reviews')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading && <p className="text-sm">…</p>}
        {!loading && failed && <p className="text-sm">{tx('Reviews are not available right now.')}</p>}
        {!loading && !failed && reviews.length === 0 && <p className="text-sm">{tx('No reviews yet')}</p>}
        {reviews.map((review) => (
          <article key={review.id} className="rounded-lg border p-4 space-y-2">
            <div className="flex flex-wrap items-center gap-2 justify-between">
              <span aria-label={tx('{n} of 5 stars', { n: review.rating })}>{'★'.repeat(review.rating)}</span>
              <Badge kind={review.status}>{tx(REVIEW_STATUS_LABEL[review.status] ?? review.status)}</Badge>
            </div>
            <p className="whitespace-pre-line">{review.body}</p>
            <p className="text-sm">{tx('Shown as {name}', { name: review.display_name })}</p>
            <p className="text-xs opacity-70">
              {[review.author_name, review.author_email].filter(Boolean).join(' · ')} · {formatDate(review.created_at)}
            </p>
            <div className="flex flex-wrap gap-2">
              {adminActionsFor(review.status).map((action) => (
                <Button
                  key={action.status}
                  size="sm"
                  variant={action.status === 'published' ? 'default' : 'outline'}
                  disabled={busyId === review.id}
                  onClick={() => change(review.id, action.status)}
                >
                  {tx(action.label)}
                </Button>
              ))}
            </div>
          </article>
        ))}
      </CardContent>
    </Card>
  );
};

const WebsitePanel = () => (
  <div className="space-y-6">
    <ReviewsBlock />
    <InstagramBlock />
  </div>
);

export default WebsitePanel;
