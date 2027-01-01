import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ user: null }));
vi.mock('@/lib/customSupabaseClient', () => ({ supabase: { rpc: vi.fn(), from: vi.fn(), auth: {} } }));
vi.mock('@/contexts/SupabaseAuthContext', () => ({ useAuth: () => auth }));

import TravelLinksEditor from '@/components/admin/trips/TravelLinksEditor';
import TripForm from '@/components/admin/trips/TripForm';
import TripManagementPanel from '@/components/admin/TripManagementPanel';
import TripParticipants from '@/components/admin/trips/TripParticipants';
import TripRefunds from '@/components/admin/trips/TripRefunds';
import TripRequests from '@/components/admin/trips/TripRequests';
import TripWhatsAppAndClub from '@/components/admin/trips/TripWhatsAppAndClub';
import { EMPTY_PERSON } from '@/lib/trips';
import NewTripsPage from '@/pages/new-frontend/NewTripsPage';
import { HelmetProvider } from 'react-helmet-async';
import PersonFields from './PersonFields';
import TripCard from './TripCard';
import TripRegistrationForm from './TripRegistrationForm';

const html = (element) => renderToStaticMarkup(<HelmetProvider><MemoryRouter>{element}</MemoryRouter></HelmetProvider>);
const trip = {
  key: 'april', name: 'La Ràpita April', arrival_date: '2027-04-20', departure_date: '2027-04-24', training_dates: ['2027-04-21', '2027-04-22', '2027-04-23'],
  training_start: '09:30', training_end: '11:30', match_start: '17:00', match_end: '18:30', small_club: 'Serramar', large_club: 'Bahiamar', covered_club: 'Colors',
  small_club_max: 8, final_club: null, price_amount: 490, max_places: 16, min_places: 8, places_left: 11, missing: 3, is_confirmed: false,
  decision_date: '2027-03-23', closing_date: '2027-04-06', practical_info: null, label: 'open',
};
const person = { id: 'p', first_name: 'Ana', last_name: 'A', date_of_birth: '2015-01-01', playtomic_level: null, level_band: 'beginner', responsible_name: 'Eva', responsible_phone: '+41791234567', health_info: null };
const detail = {
  trip: { ...trip, id: 't', slug: 'april', confirmed_at: '2027-01-01', cancelled_at: null, taken: 5, proposed_club: 'small', registration_closed: true, has_registrations: true, problems: 1 },
  registrations: [{ id: 'r', client_name: 'Eva', client_email: 'e@example.test', cancelled_at: null, invoice_error: 'partly_paid', invoice: { status: 'paid', document_nr: 'R1' }, participants: [person], companions: ['Leo'] }],
  refunds: [{ id: 'f', registration_id: 'r', amount: 20, reason: 'weather', done_at: null }],
  failed_messages: [], whatsapp: [{ name: 'Eva', phone: '+41791234567' }],
};
const actions = { busy: false, run: () => {}, ask: () => {} };

describe('trip screens', () => {
  it('shows both clubs, the minimum and the advice to wait (FR-008, FR-040)', () => {
    const out = html(<TripCard trip={trip} to="/new/trips/april" />);
    for (const text of ['Up to 8 people: Serramar', 'From 9 people: Bahiamar', 'CHF 490.00', '11 of 16', '8 people · 3 more needed', 'Wait for our confirmation']) expect(out).toContain(text);
  });

  it('offers no registration on a full trip', () => {
    const out = html(<TripCard trip={{ ...trip, label: 'full' }} to="/new/trips/april" />);
    expect(out).toContain('See the trip');
    expect(out).not.toContain('Places left');
  });

  it('sends a visitor to login and back, and shows the conditions to a client', () => {
    auth.user = null;
    expect(html(<TripRegistrationForm trip={trip} />)).toContain('/new/login?return_to=%2Fnew%2Ftrips%2Fapril');
    auth.user = { id: 'u' };
    const open = html(<TripRegistrationForm trip={trip} />);
    expect(open).toContain('Nothing to pay now');
    expect(open).not.toContain('checked=""'); // terms start unticked
    expect(html(<TripRegistrationForm trip={{ ...trip, is_confirmed: true, label: 'confirmed' }} />)).toContain('Your registration is final');
  });

  it('asks for the responsible adult only for minors, with WhatsApp unticked', () => {
    const fields = (date) => html(<PersonFields id="x" person={{ ...EMPTY_PERSON, date_of_birth: date }} errors={{}} arrival={trip.arrival_date} onChange={() => {}} />);
    expect(fields('2015-01-01')).toContain('Responsible adult');
    expect(fields('1990-01-01')).not.toContain('Responsible adult');
    expect(fields('2015-01-01')).not.toContain('checked=""');
  });

  it('renders the public page and every Admin section', () => {
    expect(html(<NewTripsPage />)).toContain('Barcelona');
    expect(html(<TripManagementPanel />)).toContain('New trip');
    expect(html(<TripForm trip={detail.trip} people={1} />)).toContain('Training days');
    expect(html(<TripParticipants detail={detail} {...actions} />)).toContain('Settle it by hand in Bexio');
    expect(html(<TripWhatsAppAndClub detail={detail} clients={1} {...actions} />)).toContain('+41791234567');
    expect(html(<TripRefunds detail={detail} {...actions} />)).toContain('Mark as refunded');
    expect(html(<TripRequests trips={[detail.trip]} requests={[{ id: 'q', name: 'Max', status: 'new', group_size: 9, preferred_dates: 'May', email: 'm@example.test', phone: '1', language: 'DE', created_at: '2027-01-01T10:00:00Z' }]} {...actions} />)).toContain('Accept');
    expect(html(<TravelLinksEditor links={[{ id: 'l', category: 'hotel', name: 'Miami', url: 'https://hotelmiamimar.com', position: 1, is_visible: true }]} {...actions} />)).toContain('Miami');
  });
});
