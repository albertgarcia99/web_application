import { useState } from 'react';
import { useToast } from '@/components/ui/use-toast';
import { setTripClub } from '@/lib/trips';
import { useTx } from '@/pages/new-frontend/newLanguage';

/** Agreed phone numbers for the WhatsApp group and the final club (FR-039, FR-040). */
const TripWhatsAppAndClub = ({ detail, clients, busy, ask }) => {
  const tx = useTx();
  const { toast } = useToast();
  const { trip, whatsapp } = detail;
  const [club, setClub] = useState('');
  const numbers = whatsapp.map((entry) => entry.phone).join('\n');
  const chosen = club || trip.final_club || trip.proposed_club;
  const names = { small: trip.small_club, large: trip.large_club };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(numbers);
      toast({ title: tx('Numbers copied') });
    } catch {
      window.prompt(tx('Copy this list'), whatsapp.map((entry) => entry.phone).join(', '));
    }
  };

  return (
    <>
      <article className="nf-card">
        <h3>WhatsApp</h3>
        {whatsapp.length === 0 ? <p>{tx('Nobody has agreed to share a number yet.')}</p> : (
          <>
            <p>{tx('Only people who agreed. You also get this list by email when all invoices are out.')}</p>
            <pre className="nf-trip-pre">{whatsapp.map((entry) => `${entry.phone}  ${entry.name}`).join('\n')}</pre>
            <button type="button" className="nf-pill border-0" onClick={copy}>{tx('Copy numbers')}</button>
          </>
        )}
      </article>
      <article className="nf-card">
        <h3>{tx('Club')}</h3>
        {trip.final_club ? <p>{tx('Confirmed club: {club}', { club: names[trip.final_club] })}</p> : (
          <p>{tx('{n} people: the website proposes {club}.', { n: trip.taken, club: names[trip.proposed_club] || '—' })}</p>
        )}
        {trip.confirmed_at && !trip.cancelled_at && trip.registration_closed ? (
          <div className="nf-form nf-clothing-inline">
            <label htmlFor="trip-club">{tx('Final club')}</label>
            <select id="trip-club" value={chosen} onChange={(event) => setClub(event.target.value)}>
              <option value="small">{names.small}</option>
              <option value="large">{names.large}</option>
            </select>
            <button
              type="button"
              className="nf-pill border-0"
              disabled={busy || chosen === trip.final_club}
              onClick={() => ask({
                title: tx('Confirm club'),
                text: tx('{n} clients will get an email with the club: {club}.', { n: clients, club: names[chosen] }),
                label: tx('Confirm club'),
                action: () => setTripClub(trip.id, chosen),
              })}
            >
              {tx('Confirm club')}
            </button>
          </div>
        ) : <p>{tx('The club is confirmed after registration closes, on a confirmed trip.')}</p>}
      </article>
    </>
  );
};

export default TripWhatsAppAndClub;
