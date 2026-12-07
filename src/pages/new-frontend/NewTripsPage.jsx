import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import NewMasthead from './NewMasthead';
import { useNewLanguage } from './newLanguage';

const PHOTOS = [
  { src: 'https://horizons-cdn.hostinger.com/31db3b70-3837-4417-85cd-c2228d2043cf/delta-hIX8c.jpg', alt: 'Ebro Delta' },
  { src: 'https://horizons-cdn.hostinger.com/31db3b70-3837-4417-85cd-c2228d2043cf/foto-grup-la-rapita-camp-gk3WD.jpeg', alt: 'The group at La Ràpita' },
  { src: 'https://horizons-cdn.hostinger.com/31db3b70-3837-4417-85cd-c2228d2043cf/foto-grup-la-rapita-xiquetys-camp-LKCMQ.jpeg', alt: 'Players and coaches on the trip' },
];

const NewTripsPage = () => {
  const { t } = useNewLanguage();
  return (
    <>
      <Helmet>
        <title>AGC Padel Academy — Trips</title>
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

        <Link to="/new/contact" className="nf-pill">{t.trips.cta}</Link>
      </section>
    </>
  );
};

export default NewTripsPage;
