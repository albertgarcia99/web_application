import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { listChildren } from '@/lib/children';
import { formatChf } from '@/lib/clothing';
import { fetchProfile } from '@/lib/profileService';
import { isProfileComplete } from '@/lib/profileValidation';
import { EMPTY_PERSON, addDays, formatTripDate, personErrors, personPayload, registerForTrip, swissToday, tripErrorMessage } from '@/lib/trips';
import NewProfileDialog from '@/pages/new-frontend/NewProfileDialog';
import { useNewLanguage, useTx } from '@/pages/new-frontend/newLanguage';
import PersonFields from './PersonFields';

const newKey = () => crypto.randomUUID();
const fullName = (profile) => `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim();

/** Registration for one trip: people, companions, summary and terms (User Story 3). */
const TripRegistrationForm = ({ trip, onRegistered }) => {
  const tx = useTx();
  const { code } = useNewLanguage();
  const { user } = useAuth();
  const here = `/new/trips/${trip.key}`;
  const [profile, setProfile] = useState(null);
  const [children, setChildren] = useState([]);
  const [people, setPeople] = useState([]); // [{ key, source, data }]
  const [companions, setCompanions] = useState([]); // [{ key, name }]
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const formRef = useRef(null);
  // The same key on a retry, so that a lost answer never registers twice (FR-013).
  const submissionKey = useRef(newKey());
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    Promise.all([fetchProfile(userId), listChildren({ parentId: userId }).catch(() => [])])
      .then(([nextProfile, nextChildren]) => {
        if (cancelled) return;
        setProfile(nextProfile);
        setChildren(nextChildren);
      })
      .catch(() => { if (!cancelled) setError(tx('Something went wrong. Please try again.')); });
    return () => { cancelled = true; };
  }, [userId, tx]);

  if (!user) {
    return (
      <article className="nf-card nf-info nf-trip-included">
        <h3>{tx('Register')}</h3>
        <p>{tx('Sign in or create an account to register. You will come back to this trip.')}</p>
        <Link to={`/new/login?return_to=${encodeURIComponent(here)}`} className="nf-pill">{tx('Sign in to register')}</Link>
      </article>
    );
  }

  const has = (source) => people.some((person) => person.source === source);
  const add = (source, data = {}) => {
    setError('');
    setPeople((current) => [...current, { key: newKey(), source, data: { ...EMPTY_PERSON, ...data } }]);
  };
  const addMe = () => add('me', {
    first_name: profile?.first_name || '', last_name: profile?.last_name || '', date_of_birth: profile?.date_of_birth || '', phone: profile?.phone || '',
  });
  const addChild = (child) => add(child.id, {
    child_id: child.id, first_name: child.first_name || '', last_name: child.last_name || '', date_of_birth: child.date_of_birth || '',
    responsible_name: fullName(profile), responsible_phone: profile?.phone || '',
  });

  const total = people.length * Number(trip.price_amount);
  const today = swissToday();
  const due = [[addDays(today, 30), addDays(trip.arrival_date, -7)].sort()[0], today].sort()[1];

  const submit = async (event) => {
    event.preventDefault();
    if (sending) return;
    setError('');
    if (people.length === 0) {
      setError(tx('Add at least one person who trains.'));
      return;
    }
    if (people.some((person) => Object.keys(personErrors(person.data, trip.arrival_date)).length > 0)) {
      setShowErrors(true);
      setError(tx('Check the fields marked in red.'));
      setTimeout(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    if (!termsAccepted) {
      setError(tx('Please accept the terms'));
      return;
    }
    if (!isProfileComplete(profile)) {
      setProfileOpen(true);
      return;
    }
    setSending(true);
    try {
      const registration = await registerForTrip({
        key: trip.key,
        submissionKey: submissionKey.current,
        participants: people.map((person) => personPayload(person.data, trip.arrival_date)),
        companions: companions.map((companion) => companion.name.trim()).filter(Boolean),
        language: code,
      });
      submissionKey.current = newKey();
      onRegistered(registration);
    } catch (failure) {
      if (failure.message === 'profile_incomplete') setProfileOpen(true);
      setError(tripErrorMessage(failure, tx));
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <form ref={formRef} className="nf-card nf-info nf-form nf-trip-included" onSubmit={submit} noValidate>
        <h3>{tx('Register')}</h3>
        <p>{tx('Who is going to train?')}</p>
        <div className="nf-row">
          {!has('me') && <button type="button" className="nf-pill is-quiet border-0 nf-trip-add" disabled={!profile} onClick={addMe}>+ {tx('Me')}</button>}
          {children.filter((child) => !has(child.id)).map((child) => (
            <button key={child.id} type="button" className="nf-pill is-quiet border-0 nf-trip-add" disabled={!profile} onClick={() => addChild(child)}>+ {child.first_name}</button>
          ))}
          <button type="button" className="nf-pill is-quiet border-0 nf-trip-add" onClick={() => add('other')}>+ {tx('Another person')}</button>
        </div>

        {people.map((person, index) => (
          <section key={person.key} className="nf-trip-person">
            <div className="nf-row nf-trip-person-head">
              <h4>{`${person.data.first_name} ${person.data.last_name}`.trim() || tx('Person {n}', { n: index + 1 })}</h4>
              <button type="button" className="nf-text-btn" onClick={() => setPeople((current) => current.filter((item) => item.key !== person.key))}>{tx('Remove')}</button>
            </div>
            <PersonFields
              id={`trip-person-${person.key}`}
              person={person.data}
              arrival={trip.arrival_date}
              errors={showErrors ? personErrors(person.data, trip.arrival_date) : {}}
              onChange={(data) => setPeople((current) => current.map((item) => (item.key === person.key ? { ...item, data } : item)))}
            />
          </section>
        ))}

        <section className="nf-trip-person">
          <h4>{tx('Companions who do not train')}</h4>
          <p>{tx('They take no place and pay nothing to us.')}</p>
          {companions.map((companion, index) => (
            <div key={companion.key} className="nf-row nf-trip-companion">
              <input
                aria-label={tx('Name of companion {n}', { n: index + 1 })}
                placeholder={tx('Full name')}
                maxLength={160}
                value={companion.name}
                onChange={(event) => setCompanions((current) => current.map((item) => (item.key === companion.key ? { ...item, name: event.target.value } : item)))}
              />
              <button type="button" className="nf-text-btn" onClick={() => setCompanions((current) => current.filter((item) => item.key !== companion.key))}>{tx('Remove')}</button>
            </div>
          ))}
          <button type="button" className="nf-text-btn" onClick={() => setCompanions((current) => [...current, { key: newKey(), name: '' }])}>+ {tx('Add a companion')}</button>
        </section>

        <section className="nf-trip-person" aria-live="polite">
          <h4>{tx('Summary')}</h4>
          <p className="nf-price">{people.length} × {formatChf(trip.price_amount)} = {formatChf(total)}</p>
          <ul>
            {trip.is_confirmed ? (
              <>
                <li>{tx('This trip is confirmed. You will get the invoice by email, to pay by bank transfer until {date}.', { date: formatTripDate(due, code) })}</li>
                <li>{tx('Your registration is final: it cannot be cancelled or refunded, except with a medical certificate.')}</li>
              </>
            ) : (
              <>
                <li><strong>{tx('Nothing to pay now')}</strong></li>
                <li>{tx('The trip goes ahead with at least {min} people. We decide on {date} at the latest.', { min: trip.min_places, date: formatTripDate(trip.decision_date, code) })}</li>
                <li>{tx('Until the trip is confirmed you can withdraw free of charge. After that, your registration cannot be cancelled or refunded, except with a medical certificate.')}</li>
              </>
            )}
            <li>{tx('Flight, hotel and car are not included.')} {!trip.is_confirmed && tx('Wait for our confirmation before you buy your flight and hotel.')}</li>
          </ul>
        </section>

        <label className="nf-check">
          <input type="checkbox" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} />
          <span>{tx('I accept the')} <a href="/new/terms" target="_blank" rel="noopener noreferrer"><u>{tx('terms and conditions')}</u></a>.</span>
        </label>
        {error && <p className="nf-error" role="alert">{error}</p>}
        <button type="submit" className="nf-pill border-0" disabled={sending || !profile}>{sending ? tx('Sending…') : tx('Submit registration')}</button>
      </form>
      <NewProfileDialog
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        onSaved={() => {
          setProfileOpen(false);
          setError('');
          fetchProfile(userId).then(setProfile).catch(() => {});
        }}
      />
    </>
  );
};

export default TripRegistrationForm;
