import { useEffect, useState } from 'react';
import { LINK_CATEGORIES, fetchTravelLinks } from '@/lib/trips';
import { RichText } from '@/pages/new-frontend/NewInfoSection';
import { useNewLanguage, useTx } from '@/pages/new-frontend/newLanguage';

/** "How to get there" (FR-030 to FR-032): order of the journey and suggested companies. */
const TravelHelp = () => {
  const { t } = useNewLanguage();
  const tx = useTx();
  const [links, setLinks] = useState([]);

  useEffect(() => {
    // Without the links the section still explains the journey.
    fetchTravelLinks().then((rows) => setLinks(rows || [])).catch(() => setLinks([]));
  }, []);

  return (
    <article className="nf-card nf-info nf-trip-included">
      <h3>{t.trips.journeyTitle}</h3>
      <ol className="nf-trip-steps">
        {t.trips.journey.map((step) => <li key={step}><RichText text={step} /></li>)}
      </ol>
      <p className="nf-note">{t.trips.journeyNotice}</p>
      <div className="nf-trip-links">
        {Object.entries(LINK_CATEGORIES).map(([category, label]) => {
          const rows = links.filter((link) => link.category === category);
          return rows.length > 0 && (
            <section key={category}>
              <h4 className="nf-kicker">{tx(label)}</h4>
              <ul>
                {rows.map((link) => (
                  <li key={`${link.name}-${link.url}`}>
                    <a href={link.url} target="_blank" rel="noopener noreferrer">{link.name} ↗</a>
                    {link.note && <small>{link.note}</small>}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </article>
  );
};

export default TravelHelp;
