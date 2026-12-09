import { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { kidsUi } from '@/components/kids/kidsCopy';
import {
  CAMP_FULL_LABEL,
  campFlyerSignedUrl,
  deriveCampStatus,
  distinctCampTypes,
  fetchPublicCamps,
  filterCampsByType,
  FUNNEL_EVENTS,
  sortPublicCamps,
  trackCampFunnelEvent,
} from '@/lib/camps';
import NewMasthead from './NewMasthead';
import NewInfoSection from './NewInfoSection';
import { useNewLanguage, useTx } from './newLanguage';

const statusCopy = (camp, status, tx) => {
  if (status === 'full') return CAMP_FULL_LABEL;
  if (status === 'closed') return tx('Registration closed');
  const places = camp.places_remaining != null ? ` · ${tx('{count} places left', { count: camp.places_remaining })}` : '';
  return `${tx('Registration open')}${places}`;
};

const campAction = (camp, status, tx) => {
  if (status === 'full') {
    return camp.waitlist_enabled
      ? { href: `/new/kids/${camp.slug}`, label: tx('Join waitlist'), quiet: true }
      : { disabled: true, label: CAMP_FULL_LABEL };
  }
  return {
    href: `/new/kids/${camp.slug}`,
    label: status === 'open' ? tx('View & register') : tx('View camp'),
    quiet: status !== 'open',
  };
};

const KIDS_PHOTOS = [
  { src: '/images/kids/kids-little-ones.jpg', alt: 'Little ones playing with their coach at AGC', position: '50% 55%' },
  { src: '/images/kids/kids-group.jpg', alt: 'A kids group with their rackets up', position: '50% 48%' },
  { src: '/images/kids/kids-juniors.jpg', alt: 'Juniors with their coach on court', position: '50% 55%' },
];

const CampPhoto = ({ camp }) => {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    let cancelled = false;
    if (!camp.flyer_path) {
      setUrl(null);
      return undefined;
    }
    campFlyerSignedUrl(camp.flyer_path).then((signed) => {
      if (!cancelled) setUrl(signed);
    });
    return () => {
      cancelled = true;
    };
  }, [camp.flyer_path]);

  if (!url) return null;
  return <img alt={`${camp.name} camp`} src={url} />;
};

const NewKidsPage = () => {
  const { code, t } = useNewLanguage();
  const tx = useTx();
  const [camps, setCamps] = useState([]);
  const [error, setError] = useState('');
  const [typeFilter, setTypeFilter] = useState(null);

  useEffect(() => {
    trackCampFunnelEvent(FUNNEL_EVENTS.PAGE_VIEW);
    fetchPublicCamps()
      .then(setCamps)
      .catch((err) => setError(err.message || tx('Could not load camps.')));
  }, []);

  const types = useMemo(() => distinctCampTypes(camps), [camps]);
  const visible = useMemo(
    () => sortPublicCamps(filterCampsByType(camps, typeFilter)),
    [camps, typeFilter],
  );

  return (
    <>
      <Helmet>
        <title>{tx('AGC Padel Academy — Kids Academy')}</title>
      </Helmet>
      <NewMasthead title={t.kids.title} lead={t.kids.lead} />
      <div className="nf-page">
        <p><Link to="/new/kids/register" className="nf-pill">{kidsUi(code).profile.register}</Link></p>
        <div className="nf-photo-row">
          {KIDS_PHOTOS.map((photo) => (
            <img key={photo.src} src={photo.src} alt={tx(photo.alt)} loading="lazy" decoding="async" style={{ objectPosition: photo.position }} />
          ))}
        </div>
        <div className="nf-info-grid">
          {t.kids.sections.map((section) => (
            <NewInfoSection key={section.title} section={section} />
          ))}
        </div>

        <section className="nf-block" aria-labelledby="kids-camps">
          <p className="nf-kicker">{t.kids.campsKicker}</p>
          <h2 id="kids-camps">{t.kids.campsTitle}</h2>
          <p className="nf-lead">{t.kids.campsText}</p>
        </section>
        {types.length > 0 && (
          <div className="nf-filters" role="group" aria-label={tx('Filter camps by type')}>
            <button type="button" className={!typeFilter ? 'is-on' : undefined} onClick={() => setTypeFilter(null)}>
              {tx('All camps')}
            </button>
            {types.map((type) => (
              <button
                key={type}
                type="button"
                className={typeFilter === type ? 'is-on' : undefined}
                onClick={() => setTypeFilter(type)}
              >
                {type}
              </button>
            ))}
          </div>
        )}
        {error && <p className="nf-error">{error}</p>}
        {!error && camps.length === 0 && <p className="nf-lead">{tx('No published camps right now. Check back soon.')}</p>}
        {!error && camps.length > 0 && visible.length === 0 && (
          <p className="nf-lead">{tx('No published camps of this type.')}</p>
        )}
        <div className="nf-camp-list">
          {visible.map((camp) => {
            const status = deriveCampStatus(camp);
            const action = campAction(camp, status, tx);
            return (
              <article key={camp.id} className="nf-card nf-camp">
                <div className="nf-camp-photo">
                  <CampPhoto camp={camp} />
                </div>
                <div className="nf-camp-copy">
                  {camp.camp_type && <p className="nf-kicker">{camp.camp_type}</p>}
                  <h3>{camp.name}</h3>
                  <p className="nf-camp-meta">{camp.start_date} → {camp.end_date}</p>
                  {camp.schedule_text && <p className="nf-camp-meta">{tx(camp.schedule_text)}</p>}
                  {(camp.min_age != null || camp.max_age != null) && (
                    <p className="nf-camp-meta">{tx('Ages')} {camp.min_age ?? '—'}–{camp.max_age ?? '—'}</p>
                  )}
                  {camp.eligibility_text && <p className="nf-camp-meta">{tx(camp.eligibility_text)}</p>}
                  <p className={`nf-camp-status is-${status}`}>{statusCopy(camp, status, tx)}</p>
                  {action.disabled ? (
                    <button type="button" className="nf-pill" disabled>{action.label}</button>
                  ) : (
                    <Link to={action.href} className={action.quiet ? 'nf-pill is-quiet' : 'nf-pill'}>{action.label}</Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </>
  );
};

export default NewKidsPage;
