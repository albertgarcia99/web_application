import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '@/components/ui/use-toast';
import { formatChf } from '@/lib/clothing';
import { LEVEL_BANDS, PAYMENT_LABELS, TRIP_LABELS, fetchMyTrips, formatTripDate, formatTripDates, tripErrorMessage, tripPaymentState, withdrawFromTrip } from '@/lib/trips';
import NewDialog from '@/pages/new-frontend/NewDialog';
import { useNewLanguage, useTx } from '@/pages/new-frontend/newLanguage';
import { TripClubs } from './TripCard';

const stateBadge = { paid: 'is-paid', cancelled: 'is-cancelled' };

/** "My trips" in My Payments (FR-024). Shows nothing to clients without trips. */
const MyTrips = ({ onInvoice }) => {
  const tx = useTx();
  const { code } = useNewLanguage();
  const { toast } = useToast();
  const [registrations, setRegistrations] = useState([]);
  const [leaving, setLeaving] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setRegistrations((await fetchMyTrips()) || []);
    } catch (error) {
      console.error('Trips fetch error:', error);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const withdraw = async () => {
    setBusy(true);
    try {
      await withdrawFromTrip(leaving.id);
      toast({ title: tx('You have withdrawn from the trip') });
    } catch (error) {
      toast({ title: tx('Could not cancel'), description: tripErrorMessage(error, tx), variant: 'destructive' });
    } finally {
      setLeaving(null);
      setBusy(false);
      load();
    }
  };

  if (registrations.length === 0) return null;
  return (
    <section className="nf-stack nf-trip-mine">
      <h2 className="nf-kicker">{tx('My trips')}</h2>
      {registrations.map((registration) => {
        const { trip, invoice, fee } = registration;
        const state = tripPaymentState(registration);
        return (
          <article key={registration.id} className="nf-card nf-info">
            <div className="nf-row">
              <h3>{trip.name}</h3>
              <span className={`nf-badge ${stateBadge[state] || 'is-pending'}`}>{tx(PAYMENT_LABELS[state])}</span>
            </div>
            <p>{formatTripDates(trip, code)} · {formatChf(registration.total_amount)}{invoice?.document_nr ? ` · ${invoice.document_nr}` : ''}</p>
            <ul>
              {registration.participants.map((person) => (
                <li key={person.id}>
                  {person.first_name} {person.last_name} · {person.playtomic_level != null ? `Playtomic ${Number(person.playtomic_level)}` : tx(LEVEL_BANDS[person.level_band])}
                </li>
              ))}
              {registration.companions.map((name, index) => <li key={`c-${index}`}>{name} · {tx('Companion')}</li>)}
            </ul>
            {!registration.cancelled_at && (
              <>
                <p>
                  {trip.is_confirmed || trip.label !== 'open'
                    ? tx(trip.is_confirmed ? 'The trip is confirmed.' : TRIP_LABELS[trip.label])
                    : tx('Waiting for confirmation: {n} more people needed. We decide on {date} at the latest.', { n: trip.missing, date: formatTripDate(trip.decision_date, code) })}
                </p>
                <p><strong>{tx('Club')}:</strong> <TripClubs trip={trip} /></p>
                {trip.is_confirmed && trip.practical_info && <p className="nf-trip-text">{trip.practical_info}</p>}
                {trip.is_confirmed && trip.emergency_contact && <p><strong>{tx('Emergency contact')}:</strong> {trip.emergency_contact}</p>}
                {(state === 'pending' || state === 'overdue') && registration.due_date && (
                  <p>{tx('Pay with the QR slip on the invoice until {date}.', { date: formatTripDate(registration.due_date, code) })}</p>
                )}
                {registration.can_withdraw && registration.withdraw_until && (
                  <p className="nf-note">{tx('The trip has changed. You can withdraw free of charge until {date}.', { date: formatTripDate(registration.withdraw_until, code) })}</p>
                )}
              </>
            )}
            {fee && <p>{tx('Reminder fee')}: {formatChf(fee.total)} · {tx(fee.status === 'paid' ? 'Paid' : fee.status === 'cancelled' ? 'Cancelled' : 'Awaiting payment')}</p>}
            <div className="nf-row">
              {invoice && invoice.status !== 'cancelled' && <button type="button" className="nf-pill border-0" onClick={() => onInvoice(invoice.id)}>{tx('Invoice (PDF)')}</button>}
              {fee && fee.status !== 'cancelled' && <button type="button" className="nf-pill is-quiet border-0" onClick={() => onInvoice(fee.id)}>{tx('Reminder fee (PDF)')}</button>}
              {registration.can_withdraw && <button type="button" className="nf-text-btn" onClick={() => setLeaving(registration)}>{tx('Withdraw')}</button>}
              {!registration.can_withdraw && !registration.cancelled_at && <Link to="/new/contact" className="nf-text-btn">{tx('Any change? Contact the academy')}</Link>}
            </div>
          </article>
        );
      })}
      <NewDialog open={Boolean(leaving)} title={tx('Withdraw from the trip?')} onClose={() => !busy && setLeaving(null)}>
        <p>{leaving?.trip.name}</p>
        <p>{tx('The whole registration is cancelled and the places are released. There is no cost.')}</p>
        <div className="nf-row">
          <button type="button" className="nf-pill is-quiet" disabled={busy} onClick={() => setLeaving(null)}>{tx('Keep it')}</button>
          <button type="button" className="nf-pill border-0" disabled={busy} onClick={withdraw}>{busy ? tx('Cancelling…') : tx('Withdraw')}</button>
        </div>
      </NewDialog>
    </section>
  );
};

export default MyTrips;
