import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import DateRequestForm from '@/components/trips/DateRequestForm';
import TravelHelp from '@/components/trips/TravelHelp';
import TripCard from '@/components/trips/TripCard';
import { fetchTrips } from '@/lib/trips';
import { RichText } from './NewInfoSection';
import NewMasthead from './NewMasthead';
import { useNewLanguage, useTx } from './newLanguage';

const PHOTOS = [
  { src: '/images/trips/la-rapita-group.jpg', alt: 'The group at La Ràpita' },
  { src: '/images/trips/la-rapita-adults.jpg', alt: 'Adult players on court at La Ràpita' },
  { src: '/images/trips/la-rapita-juniors.jpg', alt: 'Players and coaches on the trip' },
];

const NewTripsPage = () => {
  const { t } = useNewLanguage();
  const tx = useTx();
  const [trips, setTrips] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetchTrips().then((rows) => setTrips(rows || [])).catch(() => setFailed(true));
  }, []);

  return (
    <>
      <Helmet>
        <title>{tx('AGC Padel Academy — Trips')}</title>
      </Helmet>
      <NewMasthead title={t.trips.title} lead={t.trips.lead} />
      <section className="nf-page">
        <div className="nf-trip-photos">
          {PHOTOS.map((photo) => (
            <img key={photo.alt} alt={photo.alt} src={photo.src} />
          ))}
        </div>

        <div className="nf-facts">
          {t.trips.facts.map((fact) => (
            <article key={fact.label} className="nf-fact">
              <p className="nf-kicker">{fact.label}</p>
              <b>{fact.value}</b>
            </article>
          ))}
        </div>

        {failed && <p className="nf-error nf-trip-included" role="alert">{tx('The trips could not be loaded. Please try again later.')}</p>}
        {!failed && !trips && <p className="nf-lead nf-trip-included">{tx('Loading trips…')}</p>}
        {trips?.length === 0 && <p className="nf-lead nf-trip-included">{t.trips.none}</p>}
        {trips?.length > 0 && (
          <div className="nf-info-grid">
            {trips.map((trip) => <TripCard key={trip.key} trip={trip} to={`/new/trips/${trip.key}`} />)}
          </div>
        )}

        <article className="nf-card nf-info nf-trip-included">
          <h3>{t.trips.includedTitle}</h3>
          <p><RichText text={t.trips.included} /></p>
        </article>
        <article className="nf-card nf-info nf-trip-included">
          <h3>{t.trips.waitTitle}</h3>
          <p><RichText text={t.trips.wait} /></p>
        </article>

        <TravelHelp />

        <article className="nf-card nf-info nf-trip-included">
          <h3>{t.trips.faqTitle}</h3>
          {t.trips.faq.map((item) => (
            <details key={item.question} className="nf-trip-faq">
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </article>

        <DateRequestForm />
      </section>
    </>
  );
};

export default NewTripsPage;
