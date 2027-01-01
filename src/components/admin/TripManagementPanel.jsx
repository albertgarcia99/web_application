import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/components/ui/use-toast';
import {
  TRIP_LABELS, cancelTrip, confirmTrip, deleteTrip, fetchAdminTravelLinks, fetchAdminTrip, fetchAdminTrips, fetchTripRequests, formatTripDate,
  formatTripDates, publishTrip, retryTrip, tripErrorMessage,
} from '@/lib/trips';
import NewDialog from '@/pages/new-frontend/NewDialog';
import { useNewLanguage, useTx } from '@/pages/new-frontend/newLanguage';
import TravelLinksEditor from './trips/TravelLinksEditor';
import TripForm from './trips/TripForm';
import TripParticipants from './trips/TripParticipants';
import TripRefunds from './trips/TripRefunds';
import TripRequests from './trips/TripRequests';
import TripWhatsAppAndClub from './trips/TripWhatsAppAndClub';

/** Admin → Trips (spec 019). Every rule is checked again in the database. */
const TripManagementPanel = () => {
  const tx = useTx();
  const { code } = useNewLanguage();
  const { toast } = useToast();
  const [trips, setTrips] = useState(null);
  const [requests, setRequests] = useState([]);
  const [links, setLinks] = useState([]);
  const [tripId, setTripId] = useState('');
  const [detail, setDetail] = useState(null);
  const [editing, setEditing] = useState(null); // 'new' | 'edit'
  const [question, setQuestion] = useState(null); // { title, text, label, action }
  const [busy, setBusy] = useState(false);

  const fail = useCallback((error) => {
    toast({ title: tx('Trips'), description: tripErrorMessage(error, tx), variant: 'destructive' });
  }, [toast, tx]);

  const refresh = useCallback(async (id) => {
    const [nextTrips, nextRequests, nextLinks, nextDetail] = await Promise.all([
      fetchAdminTrips(), fetchTripRequests(), fetchAdminTravelLinks(), id ? fetchAdminTrip(id) : null,
    ]);
    setTrips(nextTrips || []);
    setRequests(nextRequests || []);
    setLinks(nextLinks || []);
    setDetail(nextDetail);
  }, []);
  useEffect(() => {
    setDetail(null);
    refresh(tripId).catch(fail);
  }, [tripId, refresh, fail]);

  const run = async (action, done) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      setQuestion(null);
      if (done) toast({ title: done });
    } catch (error) {
      // The question stays open: trying again repeats exactly the same action.
      fail(error);
    }
    try {
      await refresh(tripId);
    } catch (error) {
      fail(error);
    }
    setBusy(false);
  };

  const trip = detail?.trip;
  const clients = detail ? detail.registrations.filter((r) => !r.cancelled_at).length : 0;
  const live = trip && !trip.cancelled_at && trip.label !== 'finished';
  const address = trip && `${window.location.origin}/new/trips/${trip.is_private ? trip.share_token : trip.slug}`;

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(address);
      toast({ title: tx('Link copied') });
    } catch {
      window.prompt(tx('Copy this link'), address);
    }
  };

  return (
    <div className="nf-stack nf-trip-admin">
      <article className="nf-card">
        <h3>{tx('Trips')}</h3>
        {!trips && <p>{tx('Loading trips…')}</p>}
        {trips?.length === 0 && <p>{tx('No trips yet.')}</p>}
        {trips?.length > 0 && (
          <div className="nf-table-wrap">
            <table className="nf-table">
              <thead><tr><th>{tx('Trip')}</th><th>{tx('Dates')}</th><th>{tx('Places')}</th><th>{tx('Decision date')}</th><th>{tx('Status')}</th></tr></thead>
              <tbody>
                {trips.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <button type="button" className="nf-text-btn" aria-pressed={row.id === tripId} onClick={() => { setEditing(null); setTripId(row.id === tripId ? '' : row.id); }}><u>{row.name}</u></button>
                      {row.is_private && <><br /><small>{tx('Private')}</small></>}
                    </td>
                    <td>{formatTripDates(row, code)}</td>
                    <td>{tx('{n} of {total}', { n: row.taken, total: row.max_places })} · {tx('min. {n}', { n: row.min_places })}</td>
                    <td>{formatTripDate(row.decision_date, code)}</td>
                    <td>
                      <span className="nf-badge">{tx(TRIP_LABELS[row.label])}</span>
                      {row.problems > 0 && <><br /><span className="nf-error">{tx('{n} problems', { n: row.problems })}</span></>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {editing !== 'new' && <button type="button" className="nf-pill border-0" onClick={() => { setTripId(''); setEditing('new'); }}>{tx('New trip')}</button>}
      </article>

      {editing === 'new' && (
        <TripForm
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setEditing(null);
            setTripId(saved.id);
            toast({ title: tx('Trip saved as a draft') });
          }}
        />
      )}

      {trip && (
        <>
          <article className="nf-card">
            <div className="nf-row">
              <h3>{trip.name}</h3>
              <span className="nf-badge">{tx(TRIP_LABELS[trip.label])}</span>
            </div>
            <p>{formatTripDates(trip, code)}</p>
            {trip.published_at && <p style={{ overflowWrap: 'anywhere' }}>{address} <button type="button" className="nf-text-btn" onClick={copyAddress}><u>{tx('Copy link')}</u></button></p>}
            {detail.failed_messages.length > 0 && <p className="nf-error">{tx('{n} emails could not be sent.', { n: detail.failed_messages.length })}</p>}
            <div className="nf-row">
              {live && <button type="button" className="nf-pill is-quiet border-0" disabled={busy} onClick={() => setEditing('edit')}>{tx('Edit')}</button>}
              {live && !trip.published_at && (
                <button type="button" className="nf-pill border-0" disabled={busy} onClick={() => run(() => publishTrip(trip.id, true), tx('Trip published'))}>{tx('Publish')}</button>
              )}
              {live && trip.published_at && (
                <button type="button" className="nf-pill is-quiet border-0" disabled={busy} onClick={() => run(() => publishTrip(trip.id, false), tx('Trip hidden'))}>{tx('Unpublish')}</button>
              )}
              {live && !trip.confirmed_at && clients > 0 && (
                <button
                  type="button"
                  className="nf-pill border-0"
                  disabled={busy}
                  onClick={() => setQuestion({
                    title: tx('Confirm the trip?'),
                    text: tx('{taken} people are registered and the minimum is {min}. {n} clients will get an email and their invoice now. A confirmed trip cannot go back.', { taken: trip.taken, min: trip.min_places, n: clients }),
                    label: tx('Confirm trip'),
                    action: () => confirmTrip(trip.id),
                  })}
                >
                  {tx('Confirm trip')}
                </button>
              )}
              {(trip.problems > 0) && <button type="button" className="nf-pill is-quiet border-0" disabled={busy} onClick={() => run(() => retryTrip(trip.id), tx('It will be tried again in a few minutes'))}>{tx('Try again')}</button>}
              <button type="button" className="nf-text-btn" disabled={busy} onClick={() => run(async () => {})}>{tx('Refresh')}</button>
              {live && trip.has_registrations && (
                <button
                  type="button"
                  className="nf-text-btn nf-error"
                  disabled={busy}
                  onClick={() => setQuestion({
                    title: tx('Cancel the whole trip?'),
                    text: tx('{n} clients will get an email. Unpaid invoices are cancelled, and what was already paid is added to the refunds. This cannot be undone.', { n: clients }),
                    label: tx('Cancel the trip'),
                    action: () => cancelTrip(trip.id),
                  })}
                >
                  {tx('Cancel the trip')}
                </button>
              )}
              {!trip.has_registrations && (
                <button
                  type="button"
                  className="nf-text-btn nf-error"
                  disabled={busy}
                  onClick={() => setQuestion({
                    title: tx('Delete the trip?'),
                    text: tx('{name} is deleted. This cannot be undone.', { name: trip.name }),
                    label: tx('Delete'),
                    action: async () => {
                      await deleteTrip(trip.id);
                      setTripId('');
                    },
                  })}
                >
                  {tx('Delete')}
                </button>
              )}
            </div>
          </article>
          {editing === 'edit' ? (
            <TripForm
              key={`${trip.id}-${trip.updated_at}`}
              trip={trip}
              people={clients}
              onClose={() => setEditing(null)}
              onSaved={async () => {
                setEditing(null);
                await run(async () => {}, tx('Trip saved'));
              }}
            />
          ) : (
            <>
              <TripParticipants detail={detail} busy={busy} run={run} ask={setQuestion} />
              <TripWhatsAppAndClub key={trip.id} detail={detail} clients={clients} busy={busy} ask={setQuestion} />
              <TripRefunds detail={detail} busy={busy} run={run} ask={setQuestion} />
            </>
          )}
        </>
      )}

      {!tripId && editing !== 'new' && (
        <>
          <TripRequests requests={requests} trips={trips || []} busy={busy} ask={setQuestion} />
          <TravelLinksEditor links={links} busy={busy} run={run} ask={setQuestion} />
        </>
      )}

      <NewDialog open={Boolean(question)} title={question?.title} onClose={() => !busy && setQuestion(null)}>
        <p>{question?.text}</p>
        <div className="nf-row">
          <button type="button" className="nf-pill is-quiet border-0" disabled={busy} onClick={() => setQuestion(null)}>{tx('Back')}</button>
          <button type="button" className="nf-pill border-0" disabled={busy} onClick={() => run(question.action)}>{busy ? tx('Saving…') : question?.label}</button>
        </div>
      </NewDialog>
    </div>
  );
};

export default TripManagementPanel;
