import { supabase } from '@/lib/customSupabaseClient';

export const MEMBERSHIP_STATUSES = [
  'pending_payment',
  'active',
  'paused',
  'cancelled',
  'expired',
];

export const MEMBERSHIP_STATUS_LABELS = {
  pending_payment: 'Pending Payment',
  active: 'Active',
  paused: 'Paused',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

const MEMBERSHIP_FIELDS = [
  'id',
  'user_id',
  'group_id',
  'status',
  'monthly_price_amount',
  'cancellation_effective_on',
  'updated_at',
  'start_date',
  'origin',
  'source_booking_id',
  'source_lesson_code',
].join(', ');

const WITH_NAMES = `${MEMBERSHIP_FIELDS}, profiles:user_id(full_name, email), groups:group_id(name, weekday, start_time, end_time)`;

const MESSAGES = {
  duplicate: 'This client already has a live membership in that group.',
  inactiveGroup: 'That group is not active.',
  inactiveClient: 'That client is not active.',
  transition: 'That membership change is not allowed.',
  expireTooEarly: 'A cancelled membership can be expired only after its last day. It no longer takes a place in the group.',
  denied: 'You cannot change this membership.',
  price: 'Enter a monthly price greater than zero.',
  fields: 'Choose a client and a group.',
  booking: 'That purchase cannot become a membership.',
  full: 'This group is full.',
  kidsGroup: 'Memberships use adult groups.',
};

export function mapMembershipError(error) {
  const detail = `${error?.message || ''} ${error?.details || ''} ${error?.code || ''}`.toLowerCase();
  if (detail.includes('memberships_one_live') || detail.includes('duplicate') || detail.includes('23505')) {
    return new Error(MESSAGES.duplicate);
  }
  if (detail.includes('group is full')) return new Error(MESSAGES.full);
  if (detail.includes('memberships use adult groups')) return new Error(MESSAGES.kidsGroup);
  if (detail.includes('group is inactive')) return new Error(MESSAGES.inactiveGroup);
  if (detail.includes('client is inactive')) return new Error(MESSAGES.inactiveClient);
  if (detail.includes('cannot expire before the effective date')) return new Error(MESSAGES.expireTooEarly);
  if (detail.includes('transition is not allowed') || detail.includes('cannot expire')) {
    return new Error(MESSAGES.transition);
  }
  if (
    detail.includes('not permitted')
    || detail.includes('cannot change other fields')
    || detail.includes('42501')
  ) {
    return new Error(MESSAGES.denied);
  }
  return error instanceof Error ? error : new Error(error?.message || 'Membership operation failed.');
}

function boundedPage(page, pageSize) {
  const size = Math.min(100, Math.max(1, Number(pageSize) || 50));
  const current = Math.max(1, Number(page) || 1);
  return { size, current, from: (current - 1) * size };
}

/** Active adult groups with places taken (feature 014). Memberships never use kids groups. */
export async function listGroups() {
  const { data, error } = await supabase
    .from('group_overview')
    .select('id, name, weekday, start_time, end_time, is_active, capacity, places_taken, is_full')
    .eq('is_active', true)
    // Kids groups (spec 013) are sold per semester, never as adult memberships.
    .eq('program', 'adults')
    .order('weekday', { ascending: true })
    .order('start_time', { ascending: true });
  if (error) throw mapMembershipError(error);
  return data ?? [];
}

export async function listMemberships({ status = 'all', page = 1, pageSize = 50 } = {}) {
  const { size, current, from } = boundedPage(page, pageSize);
  let query = supabase
    .from('memberships')
    .select(WITH_NAMES, { count: 'exact' })
    .order('updated_at', { ascending: false })
    .order('id', { ascending: true });
  if (MEMBERSHIP_STATUSES.includes(status)) query = query.eq('status', status);
  const { data, error, count } = await query.range(from, from + size - 1);
  if (error) throw mapMembershipError(error);
  return { memberships: data ?? [], count: count ?? 0, page: current, pageSize: size };
}

export async function createMembership({ clientId, groupId, monthlyPriceAmount }) {
  if (!clientId || !groupId) return Promise.reject(new Error(MESSAGES.fields));
  const price = Number(monthlyPriceAmount);
  if (!Number.isFinite(price) || price <= 0) return Promise.reject(new Error(MESSAGES.price));
  const { data, error } = await supabase
    .from('memberships')
    .insert({
      user_id: clientId,
      group_id: groupId,
      monthly_price_amount: price.toFixed(2),
      status: 'pending_payment',
    })
    .select(MEMBERSHIP_FIELDS)
    .single();
  if (error) throw mapMembershipError(error);
  return data;
}

async function setStatus(membershipId, status) {
  const { data, error } = await supabase
    .from('memberships')
    .update({ status })
    .eq('id', membershipId)
    .select(MEMBERSHIP_FIELDS)
    .single();
  if (error) throw mapMembershipError(error);
  return data;
}

export function activateMembership(membershipId) {
  return setStatus(membershipId, 'active');
}

export function pauseMembership(membershipId) {
  return setStatus(membershipId, 'paused');
}

export function resumeMembership(membershipId) {
  return setStatus(membershipId, 'active');
}

export function cancelMembership(membershipId) {
  return setStatus(membershipId, 'cancelled');
}

/** Today in Zurich as YYYY-MM-DD, the date the database uses for membership rules. */
export function zurichToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(now);
}

/** Same rule as the database: pending can expire; cancelled only after its last day. */
export function canExpireMembership(membership, today = zurichToday()) {
  if (membership?.status === 'pending_payment') return true;
  if (membership?.status !== 'cancelled') return false;
  const end = membership.cancellation_effective_on;
  return Boolean(end) && String(end).slice(0, 10) <= today;
}

export function expireMembership(membershipId) {
  return setStatus(membershipId, 'expired');
}

export function cancelMyMembership(membershipId) {
  return cancelMembership(membershipId);
}

export async function fetchMyMemberships() {
  const { data, error } = await supabase
    .from('memberships')
    .select(`${MEMBERSHIP_FIELDS}, groups:group_id(name, weekday, start_time, end_time)`)
    .order('updated_at', { ascending: false });
  if (error) throw mapMembershipError(error);
  return data ?? [];
}

export const NO_GROUP_LABEL = 'Group to be assigned by the academy';

export const NEEDS_ATTENTION_LABELS = {
  past_purchase: 'Past purchase without a membership',
  no_group: 'No group yet',
  first_invoice_cancelled: 'First invoice cancelled',
  enrol_failed: 'Automatic enrolment failed',
  duplicate_purchase: 'Duplicate purchase',
  inactive_client_paid: 'Paid by an inactive client',
};

export function membershipGroupLabel(group, weekdays) {
  if (!group) return NO_GROUP_LABEL;
  const day = weekdays?.[group.weekday];
  const when = [day, `${group.start_time}–${group.end_time}`].filter(Boolean).join(' ');
  return `${group.name} (${when})`;
}

export async function listNeedsAttention() {
  const { data, error } = await supabase
    .from('membership_needs_attention')
    .select('kind, booking_id, membership_id, client_name, lesson_code, created_at, invoice_status')
    .order('created_at', { ascending: false });
  if (error) throw mapMembershipError(error);
  return data ?? [];
}

export async function assignMembershipGroup(membershipId, groupId) {
  if (!membershipId || !groupId) return Promise.reject(new Error(MESSAGES.fields));
  const { data, error } = await supabase
    .from('memberships')
    .update({ group_id: groupId })
    .eq('id', membershipId)
    .select(MEMBERSHIP_FIELDS)
    .single();
  if (error) throw mapMembershipError(error);
  return data;
}

export async function createMembershipFromBooking(bookingId) {
  if (!bookingId) return Promise.reject(new Error(MESSAGES.booking));
  const { data, error } = await supabase.rpc('admin_create_membership_from_booking', { p_booking_id: bookingId });
  if (error) throw mapMembershipError(error);
  if (data?.error) {
    throw new Error(data.error === 'already_enrolled' ? MESSAGES.duplicate : MESSAGES.booking);
  }
  return data;
}
