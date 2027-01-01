import { Link } from 'react-router-dom';
import { formatChf } from '@/lib/clothing';
import { TRIP_LABELS, formatTripDate, formatTripDates } from '@/lib/trips';
import { useNewLanguage, useTx } from '@/pages/new-frontend/newLanguage';

const BADGE = { open: 'is-pending', confirmed: 'is-paid' };

/** Clubs of a trip and the rule that decides between them (FR-040). */
export const TripClubs = ({ trip }) => {
  const tx = useTx();
  if (trip.final_club) return <>{trip.final_club === 'small' ? trip.small_club : trip.large_club}</>;
  if (trip.small_club === trip.large_club) return <>{trip.small_club}</>;
  return (
    <>
      {tx('Up to {n} people: {club}', { n: trip.small_club_max, club: trip.small_club })}
      <br />
      {tx('From {n} people: {club}', { n: trip.small_club_max + 1, club: trip.large_club })}
    </>
  );
};

/** One trip with everything a client needs to decide. Without `to`, the page shows it in full. */
const TripCard = ({ trip, to = null }) => {
  const tx = useTx();
  const { code } = useNewLanguage();
  const registering = trip.label === 'open' || trip.label === 'confirmed';
  const rows = [
    ['Dates', formatTripDates(trip, code)],
    ['Training', `${trip.training_dates.map((day) => formatTripDate(day, code, { weekday: 'short', day: 'numeric' })).join(', ')} · ${trip.training_start}–${trip.training_end}`],
    ['Matches', `${trip.match_start}–${trip.match_end}`],
    ['Club', <TripClubs key="club" trip={trip} />],
    ...(!to && trip.covered_club ? [['In bad weather', trip.covered_club]] : []),
    ['Price per person', `${formatChf(trip.price_amount)} · ${tx('Training only')}`],
    ...(registering ? [['Places left', tx('{n} of {total}', { n: trip.places_left, total: trip.max_places })]] : []),
    ...(trip.label === 'open' ? [
      ['Minimum', tx('{min} people · {n} more needed', { min: trip.min_places, n: trip.missing })],
      ['Decision date', formatTripDate(trip.decision_date, code)],
    ] : []),
    ...(trip.label === 'confirmed' ? [['Registration until', formatTripDate(trip.closing_date, code)]] : []),
  ];
  return (
    <article className="nf-card nf-info nf-trip-card">
      <div className="nf-row">
        <h3>{trip.name}</h3>
        <span className={`nf-badge ${BADGE[trip.label] || 'is-cancelled'}`}>{tx(TRIP_LABELS[trip.label])}</span>
      </div>
      <dl className="nf-trip-data">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{tx(label)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {trip.label === 'open' && <p className="nf-note">{tx('Wait for our confirmation before you buy your flight and hotel.')}</p>}
      {trip.label === 'full' && <p>{tx('This trip is full. Look at the other trips or ask us for other dates.')}</p>}
      {trip.label === 'cancelled' && <p>{tx('This trip is cancelled.')}</p>}
      {!to && trip.practical_info && <p className="nf-trip-text">{trip.practical_info}</p>}
      {to && (
        <Link to={to} className={`nf-pill${registering ? '' : ' is-quiet'}`} aria-label={`${registering ? tx('Register') : tx('See the trip')}: ${trip.name}`}>
          {registering ? tx('Register') : tx('See the trip')}
        </Link>
      )}
      {!to && registering && <p>{tx('Flight, hotel and car are not included.')}</p>}
    </article>
  );
};

export default TripCard;
