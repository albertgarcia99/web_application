import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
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

        <article className="nf-card nf-info nf-trip-included">
          <h3>{t.trips.includedTitle}</h3>
          <p>{t.trips.included}</p>
        </article>

        <article className="nf-card nf-info nf-trip-included">
          <h3>{t.trips.familyTitle}</h3>
          <p>{t.trips.family}</p>
        </article>

        <Link to="/new/contact" className="nf-pill">{t.trips.cta}</Link>
      </section>
    </>
  );
};

export default NewTripsPage;
