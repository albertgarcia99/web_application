import { useState } from 'react';
import {
  EMPTY_PERSON, LEVEL_BANDS, PAYMENT_LABELS, activeParticipants, cancelParticipant, formatTripDate, levelValue, participantsCsv, personErrors,
  personPayload, replaceParticipant, tripErrorMessage, tripPaymentState,
} from '@/lib/trips';
import PersonFields from '@/components/trips/PersonFields';
import NewDialog from '@/pages/new-frontend/NewDialog';
import { useNewLanguage, useTx } from '@/pages/new-frontend/newLanguage';

const SORTS = {
  registered: { label: 'Registration', compare: () => 0 },
  level: { label: 'Level', compare: (a, b) => levelValue(a) - levelValue(b) },
  name: { label: 'Name', compare: (a, b) => `${a.last_name} ${a.first_name}`.localeCompare(`${b.last_name} ${b.first_name}`) },
};

/** People of a trip: levels, payments, change of person, medical cancellation, export (FR-022, FR-025, FR-035). */
const TripParticipants = ({ detail, busy, run, ask }) => {
  const tx = useTx();
  const { code } = useNewLanguage();
  const [sort, setSort] = useState('registered');
  const [replacing, setReplacing] = useState(null); // { old, person }
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const { trip } = detail;
  const people = activeParticipants(detail).sort(SORTS[sort].compare);
  const companions = detail.registrations.filter((r) => !r.cancelled_at).flatMap((r) => r.companions.map((name) => `${name} (${r.client_name})`));
  const invoiceErrors = detail.registrations.filter((r) => r.invoice_error);
  const editable = !trip.cancelled_at;

  const download = () => {
    const url = URL.createObjectURL(new Blob([participantsCsv(detail, tx)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${trip.slug}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const replace = async () => {
    if (Object.keys(personErrors(replacing.person, trip.arrival_date)).length > 0) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await replaceParticipant(replacing.old.id, personPayload(replacing.person, trip.arrival_date));
      setReplacing(null);
      await run(async () => {}, tx('Person changed'));
    } catch (failure) {
      setError(tripErrorMessage(failure, tx));
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="nf-card">
      <h3>{tx('Participants')} ({people.length})</h3>
      {invoiceErrors.map((r) => (
        <p key={r.id} className="nf-error">
          {r.client_name}: {tx(r.invoice_error === 'partly_paid'
            ? 'The invoice is partly paid and the amount has changed. Settle it by hand in Bexio.'
            : 'The invoice could not be created yet. It is tried again automatically.')}
        </p>
      ))}
      {people.length === 0 ? <p>{tx('No registrations yet.')}</p> : (
        <>
          <div className="nf-row nf-form">
            <label htmlFor="trip-sort">{tx('Sort by')}</label>
            <select id="trip-sort" style={{ width: 'auto' }} value={sort} onChange={(event) => setSort(event.target.value)}>
              {Object.entries(SORTS).map(([value, { label }]) => <option key={value} value={value}>{tx(label)}</option>)}
            </select>
            <button type="button" className="nf-text-btn" onClick={download}>{tx('Download list (CSV)')}</button>
          </div>
          <div className="nf-table-wrap">
            <table className="nf-table">
              <thead>
                <tr><th>{tx('Name')}</th><th>{tx('Level')}</th><th>{tx('Phone')}</th><th>{tx('Client')}</th><th>{tx('Payment')}</th><th>{tx('Actions')}</th></tr>
              </thead>
              <tbody>
                {people.map(({ registration, ...person }) => (
                  <tr key={person.id}>
                    <td>
                      <strong>{person.first_name} {person.last_name}</strong><br />
                      <small>{formatTripDate(person.date_of_birth, code)}</small>
                      {person.responsible_name && <><br /><small>{tx('Responsible adult')}: {person.responsible_name} · {person.responsible_phone}</small></>}
                      {person.health_info && <><br /><small>{tx('Health')}: {person.health_info}</small></>}
                    </td>
                    <td>{person.playtomic_level != null ? Number(person.playtomic_level) : tx(LEVEL_BANDS[person.level_band])}</td>
                    <td>{person.phone || '—'}</td>
                    <td>{registration.client_name}<br /><small>{registration.client_email}</small></td>
                    <td>
                      {tx(PAYMENT_LABELS[tripPaymentState({ ...registration, trip: { is_confirmed: Boolean(trip.confirmed_at) } })])}
                      {registration.invoice?.document_nr && <><br /><small>{registration.invoice.document_nr}</small></>}
                    </td>
                    <td>
                      {editable && (
                        <>
                          <button type="button" className="nf-text-btn" disabled={busy} onClick={() => { setShowErrors(false); setError(''); setReplacing({ old: person, person: EMPTY_PERSON }); }}>{tx('Change person')}</button>
                          <br />
                          <button
                            type="button"
                            className="nf-text-btn"
                            disabled={busy}
                            onClick={() => ask({
                              title: tx('Cancel this person?'),
                              text: tx('Only with a medical certificate that you have seen. {name} is taken off the trip, the invoice is corrected, and what was already paid is added to the refunds. The client gets an email.', { name: `${person.first_name} ${person.last_name}` }),
                              label: tx('Cancel this person'),
                              action: () => cancelParticipant(person.id),
                            })}
                          >
                            {tx('Cancel (medical)')}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {companions.length > 0 && <p>{tx('Companions who do not train')}: {companions.join(', ')}</p>}

      <NewDialog open={Boolean(replacing)} title={tx('Change person')} onClose={() => !saving && setReplacing(null)}>
        {replacing && (
          <>
            <p>{tx('The new person takes the place of {name}. The price and the invoice stay the same.', { name: `${replacing.old.first_name} ${replacing.old.last_name}` })}</p>
            <PersonFields
              id="trip-replace"
              person={replacing.person}
              arrival={trip.arrival_date}
              errors={showErrors ? personErrors(replacing.person, trip.arrival_date) : {}}
              onChange={(person) => setReplacing((current) => ({ ...current, person }))}
            />
            {error && <p className="nf-error" role="alert">{error}</p>}
            <div className="nf-row">
              <button type="button" className="nf-pill is-quiet border-0" disabled={saving} onClick={() => setReplacing(null)}>{tx('Cancel')}</button>
              <button type="button" className="nf-pill border-0" disabled={saving} onClick={replace}>{saving ? tx('Saving…') : tx('Save')}</button>
            </div>
          </>
        )}
      </NewDialog>
    </article>
  );
};

export default TripParticipants;
