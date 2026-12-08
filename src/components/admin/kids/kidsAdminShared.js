// Shared labels for the Admin Kids panel (Admin screens are in English, like the rest of the Admin).

export const selectClass = 'h-10 w-full rounded-md border border-gray-700 bg-gray-950 px-3 text-sm text-white';

export const WEEKDAY_LABELS = { 0: 'Sunday', 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday' };
export const WEEKDAY_SHORT = { 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri' };

export const PROGRAMME_LABELS = {
  baby_padel: 'Baby Padel (4–6 years)',
  mini_padel: 'School group 6–8 years',
  padel_school: 'School group 8–10 years',
  junior_development: 'Padel school 11+ years',
  junior_pre_competition: 'Pre-competition 6–10 years',
  competition_team: 'Competition 11+ years',
  level_assessment: 'Level assessment',
};

export const EXPERIENCE_LABELS = {
  none: 'None',
  under_1_year: '< 1 year',
  '1_to_2_years': '1–2 years',
  over_2_years: '> 2 years',
  competitions: 'Competitions',
};

export const STATUS_LABELS = {
  waiting_group: 'Waiting for group',
  waiting_payment: 'Waiting for payment',
  active: 'Active',
  ended: 'Ended',
  cancelled: 'Cancelled',
};

export const CLOSURE_LABELS = {
  school_holiday: 'School holiday',
  school_free_day: 'School-free day',
  public_holiday: 'Public holiday',
  academy_closure: 'Academy closure',
  other: 'Other',
};

export const ERROR_LABELS = {
  group_duration_invalid: 'A Kids group lasts 60 or 90 minutes.',
  group_count_mismatch: 'Choose as many groups as days per week.',
  group_duration_mismatch: 'The group duration does not match the product.',
  groups_same_weekday: 'Each group must be on a different weekday.',
  group_not_kids_or_inactive: 'Only active Kids groups can be used.',
  group_not_weekday: 'Kids groups are Monday to Friday.',
  closure_outside_semester: 'The dates must be inside the semester.',
  invoice_already_issued: 'The invoice is already issued. Use Bexio for money changes.',
  invoice_not_cancelled: 'Cancel the invoice in Bexio first.',
  product_not_allowed: '90 minutes and 3 days are only for Pre-Competition and Competition Team.',
  reason_required: 'Please give a reason.',
  conflict: 'This name or date is already used.',
  forbidden: 'Admin only.',
};

export const errorText = (err) => ERROR_LABELS[err?.code] || err?.message || 'Something went wrong.';

export const chf = (v) => (v == null ? '—' : `CHF ${Number(v).toFixed(2)}`);

export const swissDate = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '—';
};

export const timeShort = (t) => String(t || '').slice(0, 5);
