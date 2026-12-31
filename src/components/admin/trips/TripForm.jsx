import { useState } from 'react';
import { EMPTY_TRIP, addDays, formatTripDate, saveTrip, slugify, tripDefaults, tripErrorMessage } from '@/lib/trips';
import { useNewLanguage, useTx } from '@/pages/new-frontend/newLanguage';

const NUMBERS = ['price_amount', 'max_places', 'min_places', 'small_club_max'];
const toForm = (trip) => Object.fromEntries(Object.keys(EMPTY_TRIP).map((name) => [name, trip?.[name] ?? EMPTY_TRIP[name]]));

/** Create or edit a trip (FR-001 to FR-004, FR-041). The database checks the limits. */
const TripForm = ({ trip = null, people = 0, onSaved, onClose }) => {
  const tx = useTx();
  const { code } = useNewLanguage();
  const [form, setForm] = useState(() => toForm(trip));
  const [slugEdited, setSlugEdited] = useState(Boolean(trip));
  const [error, setError] = useState('');
  const [change, setChange] = useState(''); // 'important' | 'times': waiting for a second yes
  const [saving, setSaving] = useState(false);

  const set = (patch) => {
    setChange('');
    setForm((current) => ({ ...current, ...patch }));
  };
  const setName = (name) => set(slugEdited ? { name } : { name, slug: slugify(name) });
  const setArrival = (arrival) => {
    // A new trip gets all proposed dates and times; an existing one only what is typed.
    set({ arrival_date: arrival, ...(!trip && arrival ? tripDefaults(arrival) : {}) });
  };

  const field = (name, label, props = {}, onValue = (value) => set({ [name]: value })) => (
    <label htmlFor={`trip-${name}`}>
      {tx(label)}
      <input id={`trip-${name}`} value={form[name]} onChange={(event) => onValue(event.target.value)} {...props} />
    </label>
  );
  const area = (name, label, props) => (
    <label htmlFor={`trip-${name}`}>
      {tx(label)}
      <textarea id={`trip-${name}`} rows={4} value={form[name]} onChange={(event) => set({ [name]: event.target.value })} {...props} />
    </label>
  );

  const possibleDays = [];
  if (form.arrival_date && form.departure_date) {
    for (let day = form.arrival_date; day <= form.departure_date && possibleDays.length < 15; day = addDays(day, 1)) possibleDays.push(day);
  }
  const toggleDay = (day) => set({
    training_dates: form.training_dates.includes(day) ? form.training_dates.filter((d) => d !== day) : [...form.training_dates, day].sort(),
  });

  const save = async (confirmChange) => {
    setSaving(true);
    setError('');
    try {
      const payload = { ...form, id: trip?.id || null };
      for (const name of NUMBERS) payload[name] = Number(form[name]);
      await onSaved(await saveTrip(payload, confirmChange));
    } catch (failure) {
      if (failure.message === 'change_needs_confirmation') setChange(failure.details || 'important');
      else setError(tripErrorMessage(failure, tx));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="nf-card nf-form" onSubmit={(event) => { event.preventDefault(); save(false); }}>
      <h3>{trip ? tx('Edit trip') : tx('New trip')}</h3>
      <div className="nf-trip-fields">
        {field('name', 'Name', { required: true, maxLength: 120 }, setName)}
        {field('slug', 'Web address', { required: true, maxLength: 80 }, (slug) => { setSlugEdited(true); set({ slug }); })}
        {field('arrival_date', 'Arrival', { type: 'date', required: true }, setArrival)}
        {field('departure_date', 'Departure', { type: 'date', required: true })}
      </div>
      {possibleDays.length > 0 && (
        <fieldset className="nf-trip-fieldset">
          <legend>{tx('Training days')}</legend>
          <div className="nf-row">
            {possibleDays.map((day) => (
              <label key={day} className="nf-check">
                <input type="checkbox" checked={form.training_dates.includes(day)} onChange={() => toggleDay(day)} />
                <span>{formatTripDate(day, code, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="nf-trip-fields">
        {field('training_start', 'Training from', { type: 'time', required: true })}
        {field('training_end', 'Training until', { type: 'time', required: true })}
        {field('match_start', 'Matches from', { type: 'time', required: true })}
        {field('match_end', 'Matches until', { type: 'time', required: true })}
        {field('small_club', 'Club for a small group')}
        {field('small_club_max', 'Small group: up to', { type: 'number', min: 1, required: true })}
        {field('large_club', 'Club for a larger group')}
        {field('covered_club', 'Covered club for bad weather')}
        {field('price_amount', 'Price per person (CHF)', { type: 'number', min: 0.05, step: 0.05, required: true })}
        {field('min_places', 'Minimum', { type: 'number', min: 1, required: true })}
        {field('max_places', 'Maximum', { type: 'number', min: 1, required: true })}
        {field('decision_date', 'Decision date', { type: 'date', required: true })}
        {field('closing_date', 'Registration until', { type: 'date', required: true })}
        {field('emergency_contact', 'Emergency contact (name and phone)', { maxLength: 300 })}
      </div>
      {area('practical_info', 'Practical information (clients see it as you write it)', { maxLength: 4000 })}
      <label className="nf-check">
        <input type="checkbox" checked={form.is_private} onChange={(event) => set({ is_private: event.target.checked })} />
        <span>{tx('Private trip: not on the website, only with its link')}</span>
      </label>
      {trip?.has_registrations && <p className="nf-clothing-hint">{tx('A new price applies only to new registrations.')}</p>}
      {error && <p className="nf-error" role="alert">{error}</p>}
      {change ? (
        <div className="nf-note" role="alert">
          <p>
            {tx(change === 'important'
              ? 'This changes dates or clubs. {n} clients will get an email and can withdraw free of charge for 10 days, with a full refund.'
              : 'This changes the times. {n} clients will get an email.', { n: people })}
          </p>
          <div className="nf-row">
            <button type="button" className="nf-pill border-0" disabled={saving} onClick={() => save(true)}>{tx('Change and send the emails')}</button>
            <button type="button" className="nf-text-btn" onClick={() => setChange('')}>{tx('Back')}</button>
          </div>
        </div>
      ) : (
        <div className="nf-row">
          <button type="submit" className="nf-pill border-0" disabled={saving}>{saving ? tx('Saving…') : tx('Save')}</button>
          <button type="button" className="nf-pill is-quiet border-0" onClick={onClose}>{tx('Cancel')}</button>
        </div>
      )}
    </form>
  );
};

export default TripForm;
