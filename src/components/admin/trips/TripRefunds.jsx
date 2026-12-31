import { useState } from 'react';
import { formatChf } from '@/lib/clothing';
import { REFUND_REASONS, markRefundDone, refundWeather } from '@/lib/trips';
import { useTx } from '@/pages/new-frontend/newLanguage';

/** Money to give back by hand, and sessions lost to bad weather (FR-021, FR-038). */
const TripRefunds = ({ detail, busy, run, ask }) => {
  const tx = useTx();
  const { trip, refunds, registrations } = detail;
  const [minutes, setMinutes] = useState('');
  const nameOf = (id) => registrations.find((r) => r.id === id)?.client_name || '—';

  const askWeather = () => {
    const key = crypto.randomUUID(); // one key per question: a double click refunds once
    ask({
      title: tx('Refund lost hours?'),
      text: tx('Every registration gets back the part of the price for {n} minutes. The amounts appear in this list for you to transfer.', { n: minutes }),
      label: tx('Add refunds'),
      action: async () => {
        await refundWeather(trip.id, Number(minutes), key);
        setMinutes('');
      },
    });
  };

  return (
    <article className="nf-card">
      <h3>{tx('Refunds')}</h3>
      <p>{tx('The website does not send money. Make the transfer at your bank and mark it here.')}</p>
      {refunds.length === 0 ? <p>{tx('No refunds.')}</p> : (
        <div className="nf-table-wrap">
          <table className="nf-table">
            <thead><tr><th>{tx('Client')}</th><th>{tx('Amount')}</th><th>{tx('Reason')}</th><th>{tx('Status')}</th></tr></thead>
            <tbody>
              {refunds.map((refund) => (
                <tr key={refund.id}>
                  <td>{nameOf(refund.registration_id)}</td>
                  <td>{formatChf(refund.amount)}</td>
                  <td>{tx(REFUND_REASONS[refund.reason])}</td>
                  <td>
                    {refund.done_at
                      ? tx('Refunded on {date}', { date: new Date(refund.done_at).toLocaleDateString('de-CH') })
                      : <button type="button" className="nf-text-btn" disabled={busy} onClick={() => run(() => markRefundDone(refund.id))}>{tx('Mark as refunded')}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {trip.confirmed_at && !trip.cancelled_at && (
        <form className="nf-form nf-clothing-inline" onSubmit={(event) => { event.preventDefault(); askWeather(); }}>
          <label htmlFor="trip-weather">{tx('Bad weather: minutes that could not be given at all')}</label>
          <input id="trip-weather" type="number" min="1" required value={minutes} onChange={(event) => setMinutes(event.target.value)} />
          <button type="submit" className="nf-pill is-quiet border-0" disabled={busy}>{tx('Calculate refunds')}</button>
        </form>
      )}
    </article>
  );
};

export default TripRefunds;
