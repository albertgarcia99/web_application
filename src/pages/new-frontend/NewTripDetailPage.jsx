import { useCallback, useEffect, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useParams } from 'react-router-dom';
import TripCard from '@/components/trips/TripCard';
import TripRegistrationForm from '@/components/trips/TripRegistrationForm';
import { fetchTrip, formatTripDates } from '@/lib/trips';
import NewMasthead from './NewMasthead';
import { useNewLanguage, useTx } from './newLanguage';

/** One trip and its registration. The key is the web address, or the secret link of a private trip. */
const NewTripDetailPage = () => {
  const { key } = useParams();
  const { code } = useNewLanguage();
  const tx = useTx();
  const [trip, setTrip] = useState(null);
  const [state, setState] = useState('loading');
  const [registered, setRegistered] = useState(false);
  const doneRef = useRef(null);

  // The long form disappears: bring the answer into view, above all on phones.
  useEffect(() => {
    if (registered) doneRef.current?.scrollIntoView({ block: 'center' });
  }, [registered]);

  const load = useCallback(async () => {
    try {
      const row = await fetchTrip(key);
      setTrip(row);
      setState(row ? 'ready' : 'missing');
    } catch {
      setState('failed');
    }
  }, [key]);
  useEffect(() => {
    setState('loading');
    setRegistered(false);
    load();
  }, [load]);

  if (state === 'loading') return <p className="nf-lead" style={{ padding: '48px 8%' }}>{tx('Loading trips…')}</p>;
  if (state !== 'ready') {
    return (
      <section className="nf-page">
        <p className="nf-error">{tx(state === 'missing' ? 'This trip is no longer available.' : 'The trips could not be loaded. Please try again later.')}</p>
        <Link to="/new/trips" className="nf-pill">{tx('All trips')}</Link>
      </section>
    );
  }

  return (
    <>
      <Helmet>
        <title>{`${trip.name} — AGC Padel Academy`}</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <NewMasthead title={trip.name} lead={formatTripDates(trip, code)} />
      <section className="nf-page nf-trip-detail">
        <Link to="/new/trips" className="nf-back">{tx('All trips')}</Link>
        <TripCard trip={trip} />
        {registered && (
          <article className="nf-card nf-info nf-trip-included" role="status" ref={doneRef}>
            <h3>{tx('Registration received')}</h3>
            <p>
              {tx(trip.is_confirmed
                ? 'The trip is confirmed. You will get your invoice by email.'
                : 'We will send you an email. There is nothing to pay until the trip is confirmed.')}
            </p>
            <Link to="/new/payments" className="nf-pill">{tx('My trips')}</Link>
          </article>
        )}
        {!registered && (trip.label === 'open' || trip.label === 'confirmed') && (
          <TripRegistrationForm trip={trip} onRegistered={() => { setRegistered(true); load(); }} />
        )}
        {!registered && trip.label === 'closed' && <p className="nf-note nf-trip-included">{tx('Registration for this trip is closed.')}</p>}
      </section>
    </>
  );
};

export default NewTripDetailPage;
