import { useState } from 'react';
import { requestTripDates, tripErrorMessage } from '@/lib/trips';
import { useNewLanguage, useTx } from '@/pages/new-frontend/newLanguage';

const EMPTY = { name: '', email: '', phone: '', preferred_dates: '', group_size: '', level: '', message: '', website: '' };

/** Request for other dates (FR-026). Reserves nothing. */
const DateRequestForm = () => {
  const { t, code } = useNewLanguage();
  const tx = useTx();
  const [form, setForm] = useState(EMPTY);
  const [state, setState] = useState({ sending: false, sent: false, error: '' });

  const field = (name, label, props = {}) => (
    <label htmlFor={`trip-request-${name}`}>
      {tx(label)}
      <input
        id={`trip-request-${name}`}
        value={form[name]}
        onChange={(event) => setForm((current) => ({ ...current, [name]: event.target.value }))}
        {...props}
      />
    </label>
  );

  const submit = async (event) => {
    event.preventDefault();
    if (state.sending) return;
    setState({ sending: true, sent: false, error: '' });
    try {
      await requestTripDates({ ...form, language: code });
      setForm(EMPTY);
      setState({ sending: false, sent: true, error: '' });
    } catch (error) {
      setState({ sending: false, sent: false, error: tripErrorMessage(error, tx) });
    }
  };

  return (
    <article className="nf-card nf-info nf-trip-included">
      <h3>{t.trips.requestTitle}</h3>
      <p>{t.trips.requestLead}</p>
      {state.sent ? <p className="nf-note" role="status">{tx('Thank you. We have received your request and will answer by email.')}</p> : (
        <form className="nf-form" onSubmit={submit}>
          <div className="nf-trip-fields">
            {field('name', 'Full name', { required: true, maxLength: 120, autoComplete: 'name' })}
            {field('email', 'Email', { required: true, type: 'email', maxLength: 254, autoComplete: 'email' })}
            {field('phone', 'Phone', { required: true, type: 'tel', minLength: 5, maxLength: 40, autoComplete: 'tel' })}
            {field('group_size', 'Number of people', { required: true, type: 'number', min: 1, max: 100 })}
            {field('preferred_dates', 'Preferred dates', { required: true, maxLength: 300 })}
            {field('level', 'Level of the group (optional)', { maxLength: 200 })}
          </div>
          <label htmlFor="trip-request-message">
            {tx('Message (optional)')}
            <textarea id="trip-request-message" maxLength={2000} value={form.message} onChange={(event) => setForm((current) => ({ ...current, message: event.target.value }))} />
          </label>
          {/* Trap for robots; people never see it. */}
          <div className="nf-trip-trap" aria-hidden="true">{field('website', 'Website', { tabIndex: -1, autoComplete: 'off' })}</div>
          {state.error && <p className="nf-error" role="alert">{state.error}</p>}
          <button type="submit" className="nf-pill border-0" disabled={state.sending}>{state.sending ? tx('Sending…') : tx('Send request')}</button>
        </form>
      )}
    </article>
  );
};

export default DateRequestForm;
