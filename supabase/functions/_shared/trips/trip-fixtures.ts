/** Sample message for the tests of the trip emails (feature 019). */

import type { TripMessage } from './trip-copy.ts';

export const message = (over: Partial<TripMessage> = {}): TripMessage => ({
  id: 'm', kind: 'confirmed', audience: 'client', payload: {}, language: 'DE', to: 'a@example.test', first_name: '<b>Ana</b>', client_name: 'Ana A',
  trip: {
    key: 'la-rapita-april-2027', name: 'La Ràpita – April 2027', arrival_date: '2027-04-20', departure_date: '2027-04-24',
    training_dates: ['2027-04-21', '2027-04-22', '2027-04-23'], training_start: '09:30', training_end: '11:30', match_start: '17:00', match_end: '18:30',
    small_club: 'Serramar', large_club: 'Bahiamar', covered_club: 'Padel Colors', small_club_max: 8, final_club: null,
    practical_info: 'Racket\nShoes', emergency_contact: '+41 79', decision_date: '2027-03-23', max_places: 16, min_places: 8, missing: 3, taken: 5, proposed_club: 'small',
  },
  participants: ['Ana A', '<i>Pau</i>'], total_amount: '980.00', due_date: '2027-04-13',
  invoice: { external_id: '1', document_nr: 'RE-1', status: 'issued' }, fee: { external_id: '2', document_nr: 'RE-2', total: 20 },
  numbers: [{ name: 'Ana A', phone: '+41790000001' }, { name: '<u>Pau', phone: '+41790000002' }],
  request: { name: '<script>', email: 'g@example.test', phone: '1', preferred_dates: 'May', group_size: 8, level: null, message: 'a\nb', language: 'DE' },
  ...over,
});
