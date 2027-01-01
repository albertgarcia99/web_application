import { supabase } from '@/lib/customSupabaseClient';

// Trips to La Ràpita (spec 019). Places, prices, minimum and permissions are
// decided in the database; the helpers here prepare forms and show the result.

/** Changes with the trip sections of newTerms.js. Stored with every registration. */
export const TRIPS_TERMS_VERSION = '2026-12-31';

const LOCALES = { EN: 'en-GB', ES: 'es-ES', DE: 'de-CH', FR: 'fr-CH', IT: 'it-CH' };

/** English labels; pages translate them with tx(). */
export const TRIP_LABELS = {
  draft: 'Draft',
  open: 'Open',
  confirmed: 'Confirmed',
  full: 'Full',
  closed: 'Closed',
  cancelled: 'Trip cancelled',
  finished: 'Finished',
};
export const LEVEL_BANDS = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };
export const LINK_CATEGORIES = { hotel: 'Hotels', flight: 'Flights', car: 'Car rental', insurance: 'Travel insurance' };
export const REFUND_REASONS = {
  trip_cancelled: 'Trip cancelled',
  medical: 'Medical certificate',
  change_rejected: 'Withdrew after a change',
  weather: 'Bad weather',
};

const ERROR_MESSAGES = {
  unauthenticated: 'Please sign in first.',
  profile_incomplete: 'Please complete your profile first: name, phone and address.',
  profile_inactive: 'This client profile is inactive. Contact the academy.',
  trip_unavailable: 'This trip is no longer available.',
  trip_closed: 'Registration for this trip is closed.',
  not_enough_places: 'There are not enough places. Places left: {n}.',
  no_participants: 'Add at least one person who trains.',
  invalid_participant: 'Check the name, date of birth and phone of each person.',
  level_required: 'Enter the level of each person.',
  phone_required: 'Enter a phone number with country code, for example +41 79 123 45 67.',
  responsible_adult_required: 'Each minor needs a responsible adult, with a phone number, who stays for the whole trip.',
  already_registered: 'One of these people is already registered for this trip.',
  child_not_owned: 'This child does not belong to your account.',
  terms_required: 'Please accept the terms',
  trip_confirmed: 'The trip is already confirmed. Contact the academy.',
  already_cancelled: 'This has already been cancelled.',
  too_many_requests: 'You have sent several requests already. Please try again tomorrow or contact us.',
  invalid_request: 'Check your contact details, the dates and the number of people.',
  forbidden: 'Only an Admin can do this.',
  club_required: 'Enter the club for a small group and the club for a larger group.',
  emergency_contact_required: 'Enter an emergency contact.',
  decision_date_past: 'The decision date is over.',
  condition_locked: 'People are already registered: the decision date cannot be later and the minimum cannot be higher.',
  invalid_trip: 'Check the trip: dates in order, closing date at least 8 days before arrival, decision date not after the closing date, and times.',
  slug_taken: 'Another trip already uses this web address.',
  has_registrations: 'A trip with registrations cannot be deleted.',
  trip_cancelled: 'This trip is cancelled.',
  registration_open: 'The club is confirmed after registration closes, on a confirmed trip.',
  invalid_minutes: 'Check the minutes. At most {n} are left.',
  private_trip_required: 'Create and publish a private trip for this group first.',
  already_answered: 'This request has already been answered.',
  invalid_link: 'Enter a name and a web address that starts with https://',
};

/** Translated text for an error of these functions. */
export function tripErrorMessage(error, tx) {
  const code = String(error?.message || '');
  return tx(ERROR_MESSAGES[code] || 'Something went wrong. Please try again.', { n: error?.details ?? '' });
}
export const TRIP_ERROR_TEXTS = Object.values(ERROR_MESSAGES);

async function rpc(name, params) {
  const { data, error } = await supabase.rpc(name, params);
  if (error) {
    const failure = new Error(error.message || name);
    failure.details = error.details;
    throw failure;
  }
  return data;
}

// Public
export const fetchTrips = () => rpc('trips_public');
export const fetchTrip = (key) => rpc('trip_public', { p_key: key });
export const fetchTravelLinks = () => rpc('trip_travel_links_public');
export const requestTripDates = (request) => rpc('trip_request_dates', { p_request: request });

// Client
export const fetchMyTrips = () => rpc('trips_mine');
export const withdrawFromTrip = (id) => rpc('trip_withdraw', { p_registration_id: id });
export const registerForTrip = ({ key, submissionKey, participants, companions, language }) => rpc('trip_register', {
  p_key: key,
  p_submission_key: submissionKey,
  p_participants: participants,
  p_companions: companions,
  p_language: language,
  p_terms_version: TRIPS_TERMS_VERSION,
});

// Admin
export const fetchAdminTrips = () => rpc('trip_admin_list');
export const fetchAdminTrip = (id) => rpc('trip_admin_detail', { p_trip_id: id });
export const saveTrip = (trip, confirmChange = false) => rpc('trip_admin_save', { p_trip: trip, p_confirm_change: confirmChange });
export const publishTrip = (id, published) => rpc('trip_admin_publish', { p_trip_id: id, p_published: published });
export const deleteTrip = (id) => rpc('trip_admin_delete', { p_trip_id: id });
export const confirmTrip = (id) => rpc('trip_admin_confirm', { p_trip_id: id });
export const cancelTrip = (id) => rpc('trip_admin_cancel', { p_trip_id: id });
export const setTripClub = (id, club) => rpc('trip_admin_set_club', { p_trip_id: id, p_club: club });
export const retryTrip = (id) => rpc('trip_admin_retry', { p_trip_id: id });
export const replaceParticipant = (id, person) => rpc('trip_admin_replace_participant', { p_participant_id: id, p_person: person });
export const cancelParticipant = (id) => rpc('trip_admin_cancel_participant', { p_participant_id: id });
export const refundWeather = (id, minutes, key) => rpc('trip_admin_weather_refund', { p_trip_id: id, p_minutes: minutes, p_key: key });
export const markRefundDone = (id) => rpc('trip_admin_refund_done', { p_refund_id: id });
export const fetchTripRequests = () => rpc('trip_admin_requests');
export const answerTripRequest = (id, accept, tripId = null) => rpc('trip_admin_answer_request', { p_id: id, p_accept: accept, p_trip_id: tripId });
export const fetchAdminTravelLinks = () => rpc('trip_admin_links');
export const saveTravelLink = (link) => rpc('trip_admin_save_link', { p_link: link });
export const deleteTravelLink = (id) => rpc('trip_admin_delete_link', { p_id: id });

// Dates (YYYY-MM-DD, without time zone shifts)

export function addDays(ymd, days) {
  const date = new Date(`${ymd}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Today in Switzerland. */
export function swissToday(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zurich' }).format(now);
}

export function formatTripDate(ymd, code, options = { day: 'numeric', month: 'long', year: 'numeric' }) {
  if (!ymd) return '';
  return new Intl.DateTimeFormat(LOCALES[code] || LOCALES.EN, { timeZone: 'UTC', ...options }).format(new Date(`${ymd}T00:00:00Z`));
}

export const formatTripDates = (trip, code) =>
  `${formatTripDate(trip.arrival_date, code, { weekday: 'short', day: 'numeric', month: 'long' })} – ${formatTripDate(trip.departure_date, code, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}`;

/** Under 18 on the first day of the trip. */
export function isMinorOn(dateOfBirth, arrival) {
  if (!dateOfBirth) return false;
  return `${Number(dateOfBirth.slice(0, 4)) + 18}${dateOfBirth.slice(4)}` > arrival;
}

/** Values proposed for a new trip when the Admin enters the arrival date (FR-003, FR-041). */
export function tripDefaults(arrival) {
  const month = Number(arrival.slice(5, 7));
  const summer = month >= 6 && month <= 9;
  return {
    departure_date: addDays(arrival, 4),
    training_dates: [1, 2, 3].map((n) => addDays(arrival, n)),
    training_start: '09:30',
    training_end: '11:30',
    match_start: summer ? '19:00' : '17:00',
    match_end: summer ? '20:30' : '18:30',
    decision_date: addDays(arrival, -28),
    closing_date: addDays(arrival, -14),
  };
}

export const EMPTY_TRIP = {
  slug: '', name: '', arrival_date: '', departure_date: '', training_dates: [], training_start: '09:30', training_end: '11:30',
  match_start: '17:00', match_end: '18:30', small_club: '', large_club: '', covered_club: '', small_club_max: 8, price_amount: 490,
  max_places: 16, min_places: 8, decision_date: '', closing_date: '', practical_info: '', emergency_contact: '', is_private: false,
};

export function slugify(name) {
  return String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
}

// People

/** International phone number, or null. A number that starts with one 0 is Swiss. */
export function normalizePhone(value) {
  let phone = String(value || '').replace(/[\s()./-]/g, '');
  if (phone.startsWith('00')) phone = `+${phone.slice(2)}`;
  else if (phone.startsWith('0')) phone = `+41${phone.slice(1)}`;
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : null;
}

export const EMPTY_PERSON = {
  child_id: null, first_name: '', last_name: '', date_of_birth: '', phone: '', level_type: 'playtomic', playtomic_level: '', level_band: '',
  health_info: '', whatsapp_consent: false, responsible_name: '', responsible_phone: '', responsible_stays: false,
};

/** Problems of one person: { field: English text }. The database checks the same again. */
export function personErrors(person, arrival, today = swissToday()) {
  const errors = {};
  if (!person.first_name.trim()) errors.first_name = 'Required';
  if (!person.last_name.trim()) errors.last_name = 'Required';
  if (!person.date_of_birth) errors.date_of_birth = 'Required';
  else if (person.date_of_birth > today || person.date_of_birth < '1900-01-01') errors.date_of_birth = 'Check this date.';
  if (person.level_type === 'band') {
    if (!person.level_band) errors.level = 'Required';
  } else {
    const level = Number(String(person.playtomic_level).replace(',', '.'));
    if (String(person.playtomic_level).trim() === '' || !(level >= 0 && level <= 7)) errors.level = 'Enter a number from 0 to 7.';
  }
  const phoneText = ERROR_MESSAGES.phone_required;
  if (isMinorOn(person.date_of_birth, arrival)) {
    if (!person.responsible_name.trim()) errors.responsible_name = 'Required';
    if (!normalizePhone(person.responsible_phone)) errors.responsible_phone = phoneText;
    if (!person.responsible_stays) errors.responsible_stays = 'Required';
    if (person.phone.trim() && !normalizePhone(person.phone)) errors.phone = phoneText;
  } else if (!normalizePhone(person.phone)) errors.phone = phoneText;
  return errors;
}

/** One person as trip_register expects it. */
export function personPayload(person, arrival) {
  const minor = isMinorOn(person.date_of_birth, arrival);
  return {
    child_id: person.child_id || null,
    first_name: person.first_name.trim(),
    last_name: person.last_name.trim(),
    date_of_birth: person.date_of_birth,
    phone: normalizePhone(person.phone),
    playtomic_level: person.level_type === 'band' ? null : Number(String(person.playtomic_level).replace(',', '.')),
    level_band: person.level_type === 'band' ? person.level_band : null,
    health_info: person.health_info.trim() || null,
    whatsapp_consent: person.whatsapp_consent,
    responsible_name: minor ? person.responsible_name.trim() : null,
    responsible_phone: minor ? normalizePhone(person.responsible_phone) : null,
    responsible_stays: minor && person.responsible_stays,
  };
}

/** Money state of a registration, for the client and the Admin. */
export function tripPaymentState(registration, today = swissToday()) {
  if (registration.cancelled_at) return 'cancelled';
  if (!registration.invoice) return registration.trip?.is_confirmed ? 'preparing' : 'nothing_due';
  if (registration.invoice.status === 'paid') return 'paid';
  return registration.due_date && registration.due_date < today ? 'overdue' : 'pending';
}
export const PAYMENT_LABELS = {
  cancelled: 'Cancelled',
  preparing: 'Your invoice is being prepared.',
  nothing_due: 'Nothing to pay now',
  paid: 'Paid',
  overdue: 'Payment overdue',
  pending: 'Awaiting payment',
};

const BAND_ORDER = { beginner: 1.5, intermediate: 3, advanced: 4.5 };
/** Sort value of a level; the bands sit between Playtomic levels. */
export const levelValue = (p) => (p.playtomic_level != null ? Number(p.playtomic_level) : BAND_ORDER[p.level_band] ?? 0);

/** Active participants of an Admin detail, with their registration. */
export const activeParticipants = (detail) =>
  detail.registrations.filter((r) => !r.cancelled_at)
    .flatMap((registration) => registration.participants.map((person) => ({ ...person, registration })));

// Every cell is quoted, and a cell that a spreadsheet could run as a formula
// starts with an apostrophe.
const csvCell = (value) => {
  const text = String(value ?? '');
  return `"${(/^[\s]*[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

/** Participants of a trip for a spreadsheet (FR-025). Never includes health information. */
export function participantsCsv(detail, tx) {
  const trip = { is_confirmed: Boolean(detail.trip.confirmed_at) };
  const head = ['First name', 'Last name', 'Date of birth', 'Phone', 'Level', 'Responsible adult', 'Phone of the adult', 'Client', 'Email', 'Payment'];
  const rows = activeParticipants(detail).map(({ registration, ...p }) => [
    p.first_name, p.last_name, p.date_of_birth, p.phone,
    p.playtomic_level != null ? p.playtomic_level : tx(LEVEL_BANDS[p.level_band]),
    p.responsible_name, p.responsible_phone, registration.client_name, registration.client_email,
    tx(PAYMENT_LABELS[tripPaymentState({ ...registration, trip })]),
  ]);
  return `\ufeff${[head.map(tx), ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')}`;
}
