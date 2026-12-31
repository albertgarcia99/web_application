import { useState } from 'react';
import { answerTripRequest, formatTripDate } from '@/lib/trips';
import { useNewLanguage, useTx } from '@/pages/new-frontend/newLanguage';

const STATUS = { new: 'New', accepted: 'Accepted', declined: 'Declined' };

/** Requests for other dates (FR-026). Accepting sends the link of a published private trip. */
const TripRequests = ({ requests, trips, busy, ask }) => {
  const tx = useTx();
  const { code } = useNewLanguage();
  const [chosen, setChosen] = useState({});
  const privateTrips = trips.filter((trip) => trip.is_private && trip.published_at && !trip.cancelled_at);

  return (
    <article className="nf-card">
      <h3>{tx('Requests for other dates')}</h3>
      {requests.length === 0 && <p>{tx('No requests yet.')}</p>}
      <div className="nf-stack">
        {requests.map((request) => (
          <section key={request.id} className="nf-trip-person">
            <div className="nf-row">
              <h4>{request.name}</h4>
              <span className={`nf-badge ${request.status === 'new' ? 'is-pending' : ''}`}>{tx(STATUS[request.status])}</span>
            </div>
            <p>{tx('{n} people', { n: request.group_size })} · {request.preferred_dates}{request.level ? ` · ${request.level}` : ''}</p>
            {request.message && <p className="nf-trip-text">{request.message}</p>}
            <p>{request.email} · {request.phone} · {request.language} · {formatTripDate(request.created_at.slice(0, 10), code)}</p>
            {request.status === 'new' && (
              <div className="nf-form nf-clothing-inline">
                <label htmlFor={`trip-request-${request.id}`}>{tx('Private trip for this group')}</label>
                <select id={`trip-request-${request.id}`} value={chosen[request.id] || ''} onChange={(event) => setChosen((current) => ({ ...current, [request.id]: event.target.value }))}>
                  <option value="">{tx(privateTrips.length ? 'Choose' : 'Create and publish a private trip for this group first.')}</option>
                  {privateTrips.map((trip) => <option key={trip.id} value={trip.id}>{trip.name}</option>)}
                </select>
                <div className="nf-row">
                  <button
                    type="button"
                    className="nf-pill border-0"
                    disabled={busy || !chosen[request.id]}
                    onClick={() => ask({
                      title: tx('Accept the request?'),
                      text: tx('{name} will get an email with the link of the private trip.', { name: request.name }),
                      label: tx('Accept'),
                      action: () => answerTripRequest(request.id, true, chosen[request.id]),
                    })}
                  >
                    {tx('Accept')}
                  </button>
                  <button
                    type="button"
                    className="nf-text-btn"
                    disabled={busy}
                    onClick={() => ask({
                      title: tx('Decline the request?'),
                      text: tx('{name} will get an email saying that these dates are not possible.', { name: request.name }),
                      label: tx('Decline'),
                      action: () => answerTripRequest(request.id, false),
                    })}
                  >
                    {tx('Decline')}
                  </button>
                </div>
              </div>
            )}
          </section>
        ))}
      </div>
    </article>
  );
};

export default TripRequests;
