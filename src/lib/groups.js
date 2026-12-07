import { supabase } from '@/lib/customSupabaseClient';

// Feature 014 (F1.08, first part): Admin group management.
// weekday follows the database: 0 = Sunday ... 6 = Saturday.

export const WEEKDAY_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

/** Monday first, as the academy reads the week. */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export const PROGRAM_LABELS = { adults: 'Adults', kids: 'Kids' };

const OVERVIEW_FIELDS = [
  'id',
  'name',
  'program',
  'location_id',
  'location_name',
  'weekday',
  'start_time',
  'end_time',
  'capacity',
  'label',
  'min_age',
  'max_age',
  'is_active',
  'places_taken',
  'is_full',
].join(', ');

function hhmm(time) {
  return String(time || '').slice(0, 5);
}

/** Same rule as the database trigger, for the form preview. */
export function groupDisplayName({ weekday, start_time: start, end_time: end, location, label }) {
  const parts = [
    WEEKDAY_ES[Number(weekday)] || '',
    `${hhmm(start)}–${hhmm(end)}`,
    location || '',
    label ? String(label).trim() : '',
  ];
  return parts.filter(Boolean).join(' ');
}

export function placesText(group) {
  const taken = Number(group?.places_taken) || 0;
  return `${taken} / ${group?.capacity ?? '—'}`;
}

export function ageText(group) {
  const { min_age: min, max_age: max } = group || {};
  if (min == null && max == null) return '';
  if (max == null) return `${min}+ years`;
  if (min == null) return `up to ${max} years`;
  return `${min}–${max} years`;
}

function sortKey(group) {
  return `${WEEKDAY_ORDER.indexOf(Number(group.weekday))}-${hhmm(group.start_time)}-${group.name || ''}`;
}

export function splitAndSortGroups(rows) {
  const sorted = [...(rows || [])].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  return {
    adults: sorted.filter((group) => group.program !== 'kids'),
    kids: sorted.filter((group) => group.program === 'kids'),
  };
}

export function mapGroupError(error) {
  const detail = `${error?.message || ''} ${error?.details || ''}`.toLowerCase();
  const count = detail.match(/\((\d+)\)/)?.[1];
  if (detail.includes('group end must be after start')) return new Error('End time must be after start time.');
  if (detail.includes('group ages are only for kids')) return new Error('Ages apply only to kids groups.');
  if (detail.includes('group age range is invalid') || detail.includes('groups_age_range_check')) {
    return new Error('Minimum age must not be above maximum age.');
  }
  if (detail.includes('groups_one_active_slot') || error?.code === '23505') {
    return new Error('A group with this day, time, place and label already exists.');
  }
  if (detail.includes('group has live memberships')) {
    return new Error(`This group has ${count ?? 'some'} live memberships. Move or end them first.`);
  }
  if (detail.includes('group capacity is below places taken')) {
    return new Error(`Maximum places cannot be below the ${count ?? ''} places taken.`.replace('  ', ' '));
  }
  if (error?.code === '42501' || detail.includes('row-level security')) {
    return new Error('You cannot change groups.');
  }
  return error instanceof Error ? error : new Error(error?.message || 'Group operation failed.');
}

function toNumberOrNull(value) {
  if (value === '' || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Builds the row sent to the database. The name is built by the database. */
export function groupPayload(values) {
  const kids = values.program === 'kids';
  return {
    program: kids ? 'kids' : 'adults',
    location_id: values.location_id || null,
    weekday: Number(values.weekday),
    start_time: values.start_time,
    end_time: values.end_time,
    capacity: toNumberOrNull(values.capacity),
    label: values.label && String(values.label).trim() ? String(values.label).trim() : null,
    min_age: kids ? toNumberOrNull(values.min_age) : null,
    max_age: kids ? toNumberOrNull(values.max_age) : null,
  };
}

export async function listGroupOverview() {
  const { data, error } = await supabase
    .from('group_overview')
    .select(OVERVIEW_FIELDS)
    .order('weekday', { ascending: true })
    .order('start_time', { ascending: true });
  if (error) throw mapGroupError(error);
  return data ?? [];
}

export async function listLocations() {
  const { data, error } = await supabase
    .from('locations')
    .select('id, name, is_active')
    .eq('is_active', true)
    .order('name', { ascending: true });
  if (error) throw mapGroupError(error);
  return data ?? [];
}

export async function saveGroup(values) {
  if (!values?.start_time || !values?.end_time || values?.weekday === '' || values?.weekday == null) {
    return Promise.reject(new Error('Choose a day, a start time and an end time.'));
  }
  const payload = groupPayload(values);
  if (payload.end_time <= payload.start_time) {
    return Promise.reject(new Error('End time must be after start time.'));
  }
  const query = values.id
    ? supabase.from('groups').update(payload).eq('id', values.id)
    : supabase.from('groups').insert({ ...payload, name: 'pending' });
  const { data, error } = await query.select('id, name').single();
  if (error) throw mapGroupError(error);
  return data;
}

export async function setGroupActive(groupId, active) {
  const { data, error } = await supabase
    .from('groups')
    .update({ is_active: Boolean(active) })
    .eq('id', groupId)
    .select('id, is_active')
    .single();
  if (error) throw mapGroupError(error);
  return data;
}

/** For feature 013: active kids groups that fit a child's age (public). */
export async function listPublicKidsGroups(age) {
  const { data, error } = await supabase.rpc('list_public_kids_groups', {
    p_age: age == null || age === '' ? null : Number(age),
  });
  if (error) throw mapGroupError(error);
  return data ?? [];
}
