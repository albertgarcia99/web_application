/** Server-side validation of the registration form (contracts/backend.md §1). */

export const PROGRAMMES = [
  'baby_padel', 'mini_padel', 'padel_school', 'junior_development',
  'junior_pre_competition', 'competition_team', 'level_assessment',
];
export const ADVANCED = ['junior_pre_competition', 'competition_team'];
const EXPERIENCES = ['none', 'under_1_year', '1_to_2_years', 'over_2_years', 'competitions'];
const RELATIONSHIPS = ['father', 'mother', 'legal_guardian'];
const LANGUAGES = ['EN', 'ES', 'DE', 'FR', 'IT'];

export function productAllowed(programme: unknown, duration: unknown, days: unknown): boolean {
  const p = String(programme);
  const m = Number(duration);
  const d = Number(days);
  if (!PROGRAMMES.includes(p) || ![60, 90].includes(m) || ![1, 2, 3].includes(d)) return false;
  return ADVANCED.includes(p) || (m === 60 && d <= 2);
}

const text = (v: unknown, max = 500) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max;

export type ValidationResult =
  | { ok: true }
  | { ok: false; error: 'invalid_registration' | 'product_not_allowed'; fields: string[] };

export function validateRegistrationPayload(body: Record<string, unknown>): ValidationResult {
  const bad: string[] = [];
  if (!LANGUAGES.includes(String(body.language))) bad.push('language');
  const g = (body.guardian ?? {}) as Record<string, unknown>;
  for (const f of ['name', 'address', 'postal_code_city', 'phone']) if (!text(g[f])) bad.push(`guardian.${f}`);
  if (!text(g.email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(g.email).trim())) bad.push('guardian.email');
  if (!RELATIONSHIPS.includes(String(g.relationship))) bad.push('guardian.relationship');
  if (g.billing_address != null && typeof g.billing_address !== 'string') bad.push('guardian.billing_address');
  const em = (body.emergency ?? {}) as Record<string, unknown>;
  for (const f of ['name', 'relationship', 'phone']) if (!text(em[f])) bad.push(`emergency.${f}`);

  const children = Array.isArray(body.children) ? body.children as Record<string, unknown>[] : [];
  if (children.length < 1 || children.length > 3) bad.push('children');
  const productErrors: string[] = [];
  children.forEach((c, i) => {
    const p = `children.${i}`;
    if (c.child_id != null && (typeof c.child_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(c.child_id))) bad.push(`${p}.child_id`);
    if (!text(c.first_name, 100)) bad.push(`${p}.first_name`);
    if (!text(c.last_name, 100)) bad.push(`${p}.last_name`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(c.date_of_birth ?? ''))) bad.push(`${p}.date_of_birth`);
    if (!EXPERIENCES.includes(String(c.experience))) bad.push(`${p}.experience`);
    if (!PROGRAMMES.includes(String(c.programme))) bad.push(`${p}.programme`);
    else if (!productAllowed(c.programme, c.duration_minutes, c.days_per_week)) productErrors.push(`${p}.product`);
    const days = c.preferred_weekdays ?? [];
    if (!Array.isArray(days) || days.some((d) => ![1, 2, 3, 4, 5].includes(Number(d)))) bad.push(`${p}.preferred_weekdays`);
    if (typeof c.has_medical_info !== 'boolean') bad.push(`${p}.has_medical_info`);
    else if (c.has_medical_info && !text(c.medical_details, 2000)) bad.push(`${p}.medical_details`);
    if (typeof c.photo_video_consent !== 'boolean') bad.push(`${p}.photo_video_consent`);
  });

  const a = (body.accepted ?? {}) as Record<string, unknown>;
  for (const f of ['correct_and_authorised', 'conditions', 'photo_choice']) if (a[f] !== true) bad.push(`accepted.${f}`);
  if (!text(body.conditions_version, 60)) bad.push('conditions_version');
  const s = (body.signature ?? {}) as Record<string, unknown>;
  if (!text(s.name, 200)) bad.push('signature.name');
  if (!text(s.place, 200)) bad.push('signature.place');

  if (bad.length) return { ok: false, error: 'invalid_registration', fields: bad };
  if (productErrors.length) return { ok: false, error: 'product_not_allowed', fields: productErrors };
  return { ok: true };
}
