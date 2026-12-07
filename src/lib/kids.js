import { supabase } from '@/lib/customSupabaseClient';

// Kids semester enrolment (spec 013). The browser never computes prices:
// every amount shown comes from the database (kids_quote_preview / kids_quote).

export const KIDS_LANGUAGES = ['EN', 'ES', 'DE', 'FR', 'IT'];
export const KIDS_MAX_CHILDREN = 3;
export const KIDS_CONDITIONS_VERSION = 'kids-2027-spring-v1';
export const KIDS_REGISTRATIONS_BUCKET = 'kids-registrations';

export const PROGRAMMES = [
  // Ranges use the age the child turns this calendar year (ageThisYear).
  { code: 'baby_padel', minAge: 4, maxAge: 6 },
  { code: 'mini_padel', minAge: 7, maxAge: 8 },
  { code: 'padel_school', minAge: 9, maxAge: 10 },
  { code: 'junior_pre_competition', minAge: 7, maxAge: 10 },
  { code: 'junior_development', minAge: 11, maxAge: 18 },
  { code: 'competition_team', minAge: 11, maxAge: 18 },
  { code: 'level_assessment', minAge: null, maxAge: null },
];
export const PROGRAMME_CODES = PROGRAMMES.map((p) => p.code);
export const ADVANCED_PROGRAMMES = ['junior_pre_competition', 'competition_team'];
export const EXPERIENCES = ['none', 'under_1_year', '1_to_2_years', 'over_2_years', 'competitions'];
export const GUARDIAN_RELATIONSHIPS = ['father', 'mother', 'legal_guardian'];
export const SCHOOL_WEEKDAYS = [1, 2, 3, 4, 5];
export const ENROLMENT_STATUSES = ['waiting_group', 'waiting_payment', 'active', 'cancelled'];
export const SEMESTER_STATUSES = ['draft', 'open', 'closed'];
export const CLOSURE_REASONS = ['school_holiday', 'school_free_day', 'public_holiday', 'academy_closure', 'other'];

/** FR-005a: 90 min and 3 days a week only for Pre-Competition and Competition Team. */
export function allowedProducts(programme) {
  if (!PROGRAMME_CODES.includes(programme)) return { durations: [], days: [] };
  if (ADVANCED_PROGRAMMES.includes(programme)) return { durations: [60, 90], days: [1, 2, 3] };
  return { durations: [60], days: [1, 2] };
}

export function isProductAllowed(programme, duration, days) {
  const allowed = allowedProducts(programme);
  return allowed.durations.includes(Number(duration)) && allowed.days.includes(Number(days));
}

/** Age in whole years on a given day (ISO dates). */
export function ageOn(dateOfBirth, onIso = new Date().toISOString().slice(0, 10)) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth || '')) return null;
  const [y, m, d] = dateOfBirth.split('-').map(Number);
  const [ty, tm, td] = onIso.split('-').map(Number);
  let age = ty - y;
  if (tm < m || (tm === m && td < d)) age -= 1;
  return age >= 0 ? age : null;
}

/** Age the child turns in the calendar year of the given day (groups go by birth year). */
export function ageThisYear(dateOfBirth, onIso = new Date().toISOString().slice(0, 10)) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth || '')) return null;
  const age = Number(onIso.slice(0, 4)) - Number(dateOfBirth.slice(0, 4));
  return age >= 0 ? age : null;
}

/** Soft warning only: the academy decides the programme in the end. */
export function programmeAgeMismatch(programme, age) {
  const p = PROGRAMMES.find((x) => x.code === programme);
  if (!p || p.minAge == null || age == null) return false;
  return age < p.minAge || age > p.maxAge;
}

const blank = (v) => typeof v !== 'string' || v.trim() === '';

export function emptyChild() {
  return {
    child_id: null,
    first_name: '',
    last_name: '',
    date_of_birth: '',
    school: '',
    experience: '',
    other_sports: '',
    programme: '',
    preferred_weekdays: [],
    duration_minutes: 60,
    days_per_week: 1,
    has_medical_info: null,
    medical_details: '',
    photo_video_consent: null,
  };
}

export function emptyRegistration(profile = {}) {
  const name = [profile.first_name, profile.last_name].filter(Boolean).join(' ');
  return {
    guardian: {
      name,
      relationship: '',
      address: profile.address || '',
      postal_code_city: [profile.postal_code, profile.city].filter(Boolean).join(' '),
      phone: profile.phone || '',
      email: profile.email || '',
      billing_address: '',
    },
    emergency: { name: '', relationship: '', phone: '' },
    children: [emptyChild()],
    accepted: { correct_and_authorised: false, conditions: false, photo_choice: false },
    signature: { name: '', place: '' },
  };
}

/**
 * Returns { valid, errors } where errors maps a field path to a code:
 * 'required', 'invalid', 'product_not_allowed', 'too_many_children'.
 */
export function validateRegistration(form) {
  const errors = {};
  const g = form?.guardian || {};
  for (const f of ['name', 'address', 'postal_code_city', 'phone', 'email']) {
    if (blank(g[f])) errors[`guardian.${f}`] = 'required';
  }
  if (!GUARDIAN_RELATIONSHIPS.includes(g.relationship)) errors['guardian.relationship'] = 'required';
  if (!blank(g.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.email.trim())) errors['guardian.email'] = 'invalid';

  const em = form?.emergency || {};
  for (const f of ['name', 'relationship', 'phone']) {
    if (blank(em[f])) errors[`emergency.${f}`] = 'required';
  }

  const children = Array.isArray(form?.children) ? form.children : [];
  if (children.length === 0) errors.children = 'required';
  if (children.length > KIDS_MAX_CHILDREN) errors.children = 'too_many_children';
  children.forEach((c, i) => {
    const p = `children.${i}`;
    if (blank(c.first_name)) errors[`${p}.first_name`] = 'required';
    if (blank(c.last_name)) errors[`${p}.last_name`] = 'required';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date_of_birth || '')) errors[`${p}.date_of_birth`] = 'required';
    if (!EXPERIENCES.includes(c.experience)) errors[`${p}.experience`] = 'required';
    if (!PROGRAMME_CODES.includes(c.programme)) errors[`${p}.programme`] = 'required';
    else if (!isProductAllowed(c.programme, c.duration_minutes, c.days_per_week)) {
      errors[`${p}.product`] = 'product_not_allowed';
    }
    const weekdays = Array.isArray(c.preferred_weekdays) ? c.preferred_weekdays : [];
    if (weekdays.some((d) => !SCHOOL_WEEKDAYS.includes(Number(d)))) errors[`${p}.preferred_weekdays`] = 'invalid';
    if (typeof c.has_medical_info !== 'boolean') errors[`${p}.has_medical_info`] = 'required';
    else if (c.has_medical_info && blank(c.medical_details)) errors[`${p}.medical_details`] = 'required';
    if (typeof c.photo_video_consent !== 'boolean') errors[`${p}.photo_video_consent`] = 'required';
  });

  const a = form?.accepted || {};
  for (const f of ['correct_and_authorised', 'conditions', 'photo_choice']) {
    if (a[f] !== true) errors[`accepted.${f}`] = 'required';
  }
  const s = form?.signature || {};
  if (blank(s.name)) errors['signature.name'] = 'required';
  if (blank(s.place)) errors['signature.place'] = 'required';

  return { valid: Object.keys(errors).length === 0, errors };
}

const trimOrNull = (v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);

/** Request body of the kids-submit-registration Edge Function (contracts/backend.md §1). */
export function buildRegistrationPayload(form, language) {
  const lang = KIDS_LANGUAGES.includes(String(language).toUpperCase()) ? String(language).toUpperCase() : 'EN';
  return {
    language: lang,
    guardian: {
      name: form.guardian.name.trim(),
      relationship: form.guardian.relationship,
      address: form.guardian.address.trim(),
      postal_code_city: form.guardian.postal_code_city.trim(),
      phone: form.guardian.phone.trim(),
      email: form.guardian.email.trim(),
      billing_address: trimOrNull(form.guardian.billing_address),
    },
    emergency: {
      name: form.emergency.name.trim(),
      relationship: form.emergency.relationship.trim(),
      phone: form.emergency.phone.trim(),
    },
    children: form.children.map((c) => ({
      child_id: c.child_id || null,
      first_name: c.first_name.trim(),
      last_name: c.last_name.trim(),
      date_of_birth: c.date_of_birth,
      school: trimOrNull(c.school),
      experience: c.experience,
      other_sports: trimOrNull(c.other_sports),
      programme: c.programme,
      preferred_weekdays: [...new Set((c.preferred_weekdays || []).map(Number))].sort(),
      duration_minutes: Number(c.duration_minutes),
      days_per_week: Number(c.days_per_week),
      has_medical_info: c.has_medical_info,
      medical_details: c.has_medical_info ? c.medical_details.trim() : null,
      photo_video_consent: c.photo_video_consent,
    })),
    accepted: { ...form.accepted },
    conditions_version: KIDS_CONDITIONS_VERSION,
    signature: { name: form.signature.name.trim(), place: form.signature.place.trim() },
  };
}

// ---------------------------------------------------------------------------
// Errors

export class KidsError extends Error {
  constructor(code, message, details) {
    super(message || code);
    this.code = code;
    this.details = details;
  }
}

const KNOWN_CODES = [
  'semester_not_open', 'start_week_not_available', 'child_not_owned', 'child_already_enrolled',
  'registration_not_owned', 'client_inactive', 'child_not_registered', 'invalid_items',
  'product_not_allowed', 'invalid_registration', 'enrolment_not_owned', 'already_enrolled_next_semester',
  'group_count_mismatch', 'group_duration_mismatch', 'groups_same_weekday', 'group_not_kids_or_inactive',
  'group_not_weekday', 'invoice_already_issued', 'invoice_not_cancelled', 'reason_required',
  'enrolment_not_waiting_group', 'enrolment_not_assigned', 'cannot_cancel', 'forbidden', 'total_below_zero',
];

export function mapKidsError(error) {
  if (error instanceof KidsError) return error;
  const text = `${error?.code || ''} ${error?.message || ''} ${error?.error || ''}`;
  const code = KNOWN_CODES.find((c) => text.includes(c)) || 'unknown';
  return new KidsError(code, error?.message || 'Kids request failed.', error?.details);
}

async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw mapKidsError(error);
  return data;
}

async function invokeKidsFunction(name, body) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new KidsError('not_authenticated', 'You must be signed in.');
  const { data, error } = await supabase.functions.invoke(name, {
    headers: { Authorization: `Bearer ${session.access_token}` },
    body,
  });
  if (error) {
    let parsed = null;
    const response = error.context;
    if (response && typeof response.json === 'function') {
      try { parsed = await response.json(); } catch { /* not JSON */ }
    }
    const code = parsed?.error || 'unknown';
    throw new KidsError(code, parsed?.message || error.message, parsed?.fields || parsed?.details);
  }
  return data;
}

// ---------------------------------------------------------------------------
// Parent

export const submitRegistration = (payload) => invokeKidsFunction('kids-submit-registration', payload);

export async function listSemesters({ openOnly = false } = {}) {
  let query = supabase
    .from('kids_semesters')
    .select('id, name, starts_on, ends_on, status')
    .order('starts_on', { ascending: true });
  if (openOnly) query = query.eq('status', 'open');
  const { data, error } = await query;
  if (error) throw mapKidsError(error);
  return data ?? [];
}

export const listCountingWeeks = (semesterId) => rpc('kids_semester_weeks', { p_semester_id: semesterId });

const toItems = (items) => items.map((i) => ({ child_id: i.child_id, start_week: i.start_week }));

export const quotePreview = (semesterId, items) =>
  rpc('kids_quote_preview', { p_semester_id: semesterId, p_items: toItems(items) });

/** Only child and start week are sent; the database recomputes every amount. */
export const purchase = (registrationId, semesterId, items) =>
  rpc('kids_purchase', { p_registration_id: registrationId || null, p_semester_id: semesterId, p_items: toItems(items) });

export const setContinuation = (enrolmentId, continues) =>
  rpc('kids_set_continuation', { p_enrolment_id: enrolmentId, p_continues: Boolean(continues) });

const ENROLMENT_SELECT = `
  id, semester_id, child_id, parent_id, registration_id, purchase_id, programme, duration_minutes,
  days_per_week, start_week, price_per_session, estimated_sessions, estimated_total, sessions,
  base_amount, sibling_pct, sibling_amount, manual_adjustment, manual_adjustment_reason, total_amount,
  status, invoice_document_id, invoice_issued_at, reminder_sent_at, late_fee_document_id,
  late_fee_amount, late_fee_issued_at, activated_at, continues_next_semester, created_at,
  semester:kids_semesters ( id, name, starts_on, ends_on, status ),
  child:children ( id, first_name, last_name, date_of_birth ),
  groups:kids_enrolment_groups ( weekday, group:groups ( id, name, weekday, start_time, end_time ) )
`;

export async function listMyKidsEnrolments() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from('kids_enrolments')
    .select(`${ENROLMENT_SELECT},
      registration:kids_registrations ( id, pdf_path ),
      invoice:billing_documents!kids_enrolments_invoice_document_id_fkey ( id, document_nr, status ),
      late_fee:billing_documents!kids_enrolments_late_fee_document_id_fkey ( id, document_nr, status )`)
    .eq('parent_id', user.id)
    .order('created_at', { ascending: false });
  if (error) throw mapKidsError(error);
  return data ?? [];
}

/** Children registered by this parent, latest answers first (for step 2 and "choose start week"). */
export async function listMyRegisteredChildren() {
  const { data, error } = await supabase
    .from('kids_registration_children')
    .select('registration_id, child_id, first_name, last_name, programme, duration_minutes, days_per_week, registration:kids_registrations ( id, signed_at, pdf_path )')
    .order('created_at', { ascending: false });
  if (error) throw mapKidsError(error);
  const seen = new Set();
  return (data ?? []).filter((row) => (seen.has(row.child_id) ? false : seen.add(row.child_id)));
}

export async function myRegistrationPdf(pdfPath) {
  if (!pdfPath) throw new KidsError('pdf_missing', 'The PDF is not ready yet.');
  const { data, error } = await supabase.storage.from(KIDS_REGISTRATIONS_BUCKET).createSignedUrl(pdfPath, 600);
  if (error) throw mapKidsError(error);
  return data?.signedUrl;
}

/** Kids semester or late-fee invoice PDF as a blob URL (billing-invoice-document, owner or admin). */
export async function fetchKidsInvoicePdf(documentId) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new KidsError('unauthenticated', 'You must be signed in.');
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/billing-invoice-document`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ kids_document_id: documentId }),
  });
  if (!res.ok) throw new KidsError('invoice_unavailable', `Invoice document request failed (${res.status})`);
  return URL.createObjectURL(await res.blob());
}

/** The open semester a child can be enrolled in next (none if already enrolled there). */
export function nextSemesterFor(childId, enrolments = [], openSemesters = []) {
  const taken = new Set(enrolments.filter((e) => e.child_id === childId && e.status !== 'cancelled').map((e) => e.semester_id));
  return openSemesters.find((s) => !taken.has(s.id)) ?? null;
}

/** 'ended' is derived: active and the semester is over. */
export function displayStatus(enrolment, todayIso = new Date().toISOString().slice(0, 10)) {
  if (enrolment?.status === 'active' && enrolment?.semester?.ends_on && enrolment.semester.ends_on < todayIso) {
    return 'ended';
  }
  return enrolment?.status || 'waiting_group';
}

// ---------------------------------------------------------------------------
// Admin

export const kidsAdmin = (action, body = {}) => invokeKidsFunction('kids-admin', { action, ...body });

export const saveSemester = (semester) => kidsAdmin('semester_save', { semester });
export const saveClosure = (closure) => kidsAdmin('closure_save', { closure });
export const deleteClosure = (closureId) => kidsAdmin('closure_delete', { closure_id: closureId });
export const assignGroups = (enrolmentId, groupIds) => kidsAdmin('assign', { enrolment_id: enrolmentId, group_ids: groupIds });
export const reassignGroups = (enrolmentId, groupIds, reason) =>
  kidsAdmin('reassign', { enrolment_id: enrolmentId, group_ids: groupIds, reason });
export const changeProduct = (enrolmentId, product, reason) =>
  kidsAdmin('change_product', { enrolment_id: enrolmentId, ...product, reason });
export const adjustEnrolment = (enrolmentId, amount, reason) =>
  kidsAdmin('adjust', { enrolment_id: enrolmentId, amount, reason });
export const cancelEnrolment = (enrolmentId, reason) => kidsAdmin('cancel', { enrolment_id: enrolmentId, reason });
export const retryInvoice = (enrolmentId) => kidsAdmin('retry_invoice', { enrolment_id: enrolmentId });
export const registrationPdfUrl = (registrationId) => kidsAdmin('registration_pdf', { registration_id: registrationId });

export async function listClosures(semesterId) {
  const { data, error } = await supabase
    .from('kids_semester_closures')
    .select('id, semester_id, starts_on, ends_on, reason_type, note')
    .eq('semester_id', semesterId)
    .order('starts_on', { ascending: true });
  if (error) throw mapKidsError(error);
  return data ?? [];
}

export const getSemesterCalendar = (semesterId) => rpc('kids_semester_calendar', { p_semester_id: semesterId });

/** Sessions per weekday (1–5) and the list of excluded dates, from kids_semester_calendar rows. */
export function summarizeCalendar(rows = []) {
  const sessions = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const excluded = [];
  for (const r of rows) {
    if (r.is_teaching) sessions[r.weekday] = (sessions[r.weekday] || 0) + 1;
    else excluded.push({ day: r.day, weekday: r.weekday, reason_type: r.reason_type, note: r.note });
  }
  return { sessions, excluded };
}

export async function listKidsGroups({ includeInactive = true } = {}) {
  let query = supabase
    .from('groups')
    .select('id, name, weekday, start_time, end_time, capacity, is_active, program')
    .eq('program', 'kids')
    .order('weekday', { ascending: true })
    .order('start_time', { ascending: true });
  if (!includeInactive) query = query.eq('is_active', true);
  const { data, error } = await query;
  if (error) throw mapKidsError(error);
  return data ?? [];
}

/** Duration in minutes of a group from its "HH:MM[:SS]" times. */
export function groupDuration(group) {
  const toMin = (t) => {
    const [h, m] = String(t || '').split(':').map(Number);
    return h * 60 + (m || 0);
  };
  return toMin(group?.end_time) - toMin(group?.start_time);
}

export async function listEnrolments({ semesterId, status } = {}) {
  let query = supabase
    .from('kids_enrolments')
    .select(`${ENROLMENT_SELECT},
      parent:profiles!kids_enrolments_parent_id_fkey ( id, first_name, last_name, email ),
      registration:kids_registrations ( id, language, guardian_name, phone, email ),
      invoice:billing_documents!kids_enrolments_invoice_document_id_fkey ( id, document_nr, status ),
      late_fee:billing_documents!kids_enrolments_late_fee_document_id_fkey ( id, document_nr, status )`)
    .order('created_at', { ascending: false });
  if (semesterId) query = query.eq('semester_id', semesterId);
  if (ENROLMENT_STATUSES.includes(status)) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) throw mapKidsError(error);
  return data ?? [];
}

/** Registration answers of one child (detail view: medical information shown only here). */
export async function getRegistrationChild(registrationId, childId) {
  const { data, error } = await supabase
    .from('kids_registration_children')
    .select('*')
    .eq('registration_id', registrationId)
    .eq('child_id', childId)
    .maybeSingle();
  if (error) throw mapKidsError(error);
  return data;
}

export async function listRegistrations() {
  const { data, error } = await supabase
    .from('kids_registrations')
    .select('id, parent_id, language, guardian_name, email, phone, signed_at, pdf_path, academy_emailed_at, parent_emailed_at, children:kids_registration_children ( child_id, first_name, last_name, programme )')
    .order('signed_at', { ascending: false });
  if (error) throw mapKidsError(error);
  return data ?? [];
}

/** Rows of the Admin-only export view; filter by semester name or by calendar year of registration. */
export async function fetchExportRows({ semester, year } = {}) {
  let query = supabase.from('kids_registration_export').select('*').order('registered_at', { ascending: true });
  if (semester) query = query.eq('semester', semester);
  if (year) query = query.gte('registered_at', `${year}-01-01`).lt('registered_at', `${Number(year) + 1}-01-01`);
  const { data, error } = await query;
  if (error) throw mapKidsError(error);
  return data ?? [];
}

const CSV_COLUMNS = [
  ['registered_at', 'Registered / Angemeldet'],
  ['language', 'Language / Sprache'],
  ['semester', 'Semester'],
  ['child_first_name', 'Child first name / Vorname Kind'],
  ['child_last_name', 'Child last name / Nachname Kind'],
  ['date_of_birth', 'Date of birth / Geburtsdatum'],
  ['school', 'School / Schule'],
  ['experience', 'Experience / Erfahrung'],
  ['other_sports', 'Other sports / Andere Sportarten'],
  ['programme', 'Programme / Programm'],
  ['duration_minutes', 'Minutes / Minuten'],
  ['days_per_week', 'Days per week / Tage pro Woche'],
  ['preferred_weekdays', 'Preferred days / Bevorzugte Tage'],
  ['start_week', 'Start week / Startwoche'],
  ['status', 'Status'],
  ['weekdays', 'Days / Tage'],
  ['group_names', 'Groups / Gruppen'],
  ['sessions', 'Sessions / Lektionen'],
  ['total', 'Total CHF'],
  ['invoice_number', 'Invoice / Rechnung'],
  ['invoice_status', 'Payment / Zahlung'],
  ['continues_next_semester', 'Continues / Macht weiter'],
  ['has_medical_info', 'Medical info / Medizinische Angaben'],
  ['medical_details', 'Medical details / Details'],
  ['photo_video_consent', 'Photo/video / Foto/Video'],
  ['guardian_name', 'Guardian / Erziehungsberechtigte(r)'],
  ['guardian_relationship', 'Relationship / Beziehung'],
  ['address', 'Address / Adresse'],
  ['postal_code_city', 'Postcode city / PLZ Ort'],
  ['phone', 'Phone / Telefon'],
  ['email', 'Email / E-Mail'],
  ['billing_address', 'Billing address / Rechnungsadresse'],
  ['emergency_name', 'Emergency contact / Notfallkontakt'],
  ['emergency_relationship', 'Emergency relationship / Beziehung Notfall'],
  ['emergency_phone', 'Emergency phone / Telefon Notfall'],
  ['signed_name', 'Signed by / Unterschrieben von'],
  ['signed_place', 'Place / Ort'],
];

const WEEKDAY_SHORT = { 1: 'Mo', 2: 'Di', 3: 'Mi', 4: 'Do', 5: 'Fr' };

function csvValue(key, row) {
  let v = row[key];
  if (key === 'programme' && v == null) v = row.registered_programme;
  if (key === 'duration_minutes' && v == null) v = row.registered_duration_minutes;
  if (key === 'days_per_week' && v == null) v = row.registered_days_per_week;
  if (Array.isArray(v)) v = v.map((d) => WEEKDAY_SHORT[d] || d).join(' ');
  if (typeof v === 'boolean') v = v ? 'yes / ja' : 'no / nein';
  if (v == null) return '';
  return String(v);
}

function csvCell(text) {
  if (/[";\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** CSV for Swiss Excel: UTF-8 with BOM, semicolon separator, CRLF lines. */
export function buildKidsCsv(rows = []) {
  const header = CSV_COLUMNS.map(([, label]) => csvCell(label)).join(';');
  const lines = rows.map((row) => CSV_COLUMNS.map(([key]) => csvCell(csvValue(key, row))).join(';'));
  return `﻿${[header, ...lines].join('\r\n')}\r\n`;
}

export function downloadTextFile(filename, text, type = 'text/csv;charset=utf-8') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
