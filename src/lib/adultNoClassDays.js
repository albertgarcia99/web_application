import { supabase } from '@/lib/customSupabaseClient';

// Feature 015: days without adult class. Members whose Group has class on
// one of these days pay less that month. Admin only (RLS); days in a month
// that has already been invoiced are locked by the database.

export const NO_CLASS_REASONS = ['public_holiday', 'academy_holiday', 'other'];

export const NO_CLASS_REASON_LABELS = {
  public_holiday: 'Public holiday',
  academy_holiday: 'Academy holiday',
  other: 'Other',
};

export const LOCKED_MESSAGE = 'That month is already invoiced. Correct it by hand in Bexio.';

const MAX_RANGE_DAYS = 92;
const MAX_NOTE = 200;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dayNumber(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
}

/** "Fri 01.01.2027" without timezone shifts. */
export function formatSwissDate(iso, translate = (text) => text) {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  const weekday = WEEKDAYS[new Date(Date.UTC(Number(y), Number(m) - 1, Number(d))).getUTCDay()];
  return `${translate(weekday)} ${d}.${m}.${y}`;
}

export function formatRange(row, translate) {
  if (!row?.starts_on) return '';
  if (!row.ends_on || row.ends_on === row.starts_on) return formatSwissDate(row.starts_on, translate);
  return `${formatSwissDate(row.starts_on, translate)} – ${formatSwissDate(row.ends_on, translate)}`;
}

/** Current month in Europe/Zurich as "YYYY-MM". */
function zurichMonth(now) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Zurich',
    year: 'numeric',
    month: '2-digit',
  }).format(now).slice(0, 7);
}

/** Same rule as the database: a day in the current Zurich month or earlier is locked. */
export function isMonthLocked(dateIso, now = new Date()) {
  if (!dateIso) return false;
  return String(dateIso).slice(0, 7) <= zurichMonth(now);
}

/** Returns an error text, or '' when the day can be saved. */
export function validateNoClassDay(day) {
  const start = day?.starts_on;
  const end = day?.ends_on || start;
  if (!start) return 'Choose a date.';
  if (end < start) return 'The end date must be on or after the start date.';
  if (dayNumber(end) - dayNumber(start) > MAX_RANGE_DAYS) return `A range can be at most ${MAX_RANGE_DAYS + 1} days.`;
  if (!NO_CLASS_REASONS.includes(day?.reason)) return 'Choose a reason.';
  if (day?.note && String(day.note).trim().length > MAX_NOTE) return `The note can be at most ${MAX_NOTE} characters.`;
  return '';
}

export function friendlyError(error) {
  const text = String(error?.message || error || '');
  if (text.includes('month_already_invoiced')) return LOCKED_MESSAGE;
  if (error?.code === '42501' || /row-level security/i.test(text)) return 'Only an Admin can change no-class days.';
  return text || 'Could not save the no-class day.';
}

function payload(day) {
  const note = String(day.note ?? '').trim();
  return {
    starts_on: day.starts_on,
    ends_on: day.ends_on || day.starts_on,
    reason: day.reason,
    note: note || null,
  };
}

export async function listNoClassDays() {
  const { data, error } = await supabase
    .from('adult_no_class_days')
    .select('id, starts_on, ends_on, reason, note')
    .order('starts_on', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function saveNoClassDay(day) {
  const row = payload(day);
  const query = day.id
    ? supabase.from('adult_no_class_days').update(row).eq('id', day.id)
    : supabase.from('adult_no_class_days').insert(row);
  const { error } = await query;
  if (error) throw new Error(friendlyError(error));
}

export async function deleteNoClassDay(id) {
  const { error } = await supabase.from('adult_no_class_days').delete().eq('id', id);
  if (error) throw new Error(friendlyError(error));
}
