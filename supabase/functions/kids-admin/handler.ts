/**
 * kids-admin — Admin actions for Kids semesters, groups and enrolments (spec 013).
 * Contract: specs/features/013-kids-semester-memberships/contracts/backend.md §5
 */

import { bearer, errorResponse, isUuid, json, type KidsDb, RestError } from '../_shared/kids/rest.ts';

export interface InvoiceOutcome {
  issued: boolean;
  document_nr?: string | null;
  emailed?: boolean;
  error?: string;
}

export interface KidsAdminDeps {
  db: KidsDb;
  /** Issues the semester invoice and emails the parent (Phase US3). */
  issueInvoiceAndNotify?: (enrolmentId: string) => Promise<InvoiceOutcome>;
  log?: (event: Record<string, unknown>) => void;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}(:\d{2})?$/;
const SEMESTER_STATUSES = ['draft', 'open', 'closed'];
const CLOSURE_REASONS = ['school_holiday', 'school_free_day', 'public_holiday', 'academy_closure', 'other'];

const SQL_CODES_422 = new Set([
  'product_not_allowed', 'group_count_mismatch', 'group_duration_mismatch', 'groups_same_weekday',
  'group_not_kids_or_inactive', 'group_not_weekday', 'group_not_found', 'reason_required', 'total_below_zero',
  'weekdays_do_not_match_days',
]);
const SQL_CODES_409 = new Set([
  'enrolment_not_waiting_group', 'enrolment_not_assigned', 'invoice_already_issued', 'invoice_not_cancelled',
  'cannot_cancel', 'enrolment_cancelled',
]);

function minutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

type Body = Record<string, unknown>;
type Ctx = { actor: string; body: Body; deps: KidsAdminDeps };

function invalid(fields: string[]): Response {
  return errorResponse('invalid_request', 422, `Missing or invalid: ${fields.join(', ')}`, { fields });
}

async function semesterSave({ actor, body, deps }: Ctx): Promise<Response> {
  const s = (body.semester ?? {}) as Body;
  const bad: string[] = [];
  const name = typeof s.name === 'string' ? s.name.trim() : '';
  if (!name || name.length > 60) bad.push('name');
  if (!ISO_DATE.test(String(s.starts_on ?? ''))) bad.push('starts_on');
  if (!ISO_DATE.test(String(s.ends_on ?? ''))) bad.push('ends_on');
  if (!bad.length && String(s.ends_on) <= String(s.starts_on)) bad.push('ends_on');
  const status = s.status === undefined ? 'draft' : String(s.status);
  if (!SEMESTER_STATUSES.includes(status)) bad.push('status');
  if (s.id !== undefined && s.id !== null && !isUuid(s.id)) bad.push('id');
  if (bad.length) return invalid(bad);

  const row = { name, starts_on: s.starts_on, ends_on: s.ends_on, status, updated_by: actor, updated_at: new Date().toISOString() };
  if (s.id) {
    const before = await deps.db.select<{ status: string }>('kids_semesters', `id=eq.${s.id}&select=status`);
    if (!before.length) return errorResponse('not_found', 404);
    const previous = before[0].status;
    const [saved] = await deps.db.update('kids_semesters', `id=eq.${s.id}`, row);
    if (previous !== status) {
      deps.log?.({ event: 'semester_status_changed', semester_id: s.id, from: previous, to: status, actor });
    }
    return json({ semester: saved, status_changed: previous !== status });
  }
  const [saved] = await deps.db.insert('kids_semesters', row);
  deps.log?.({ event: 'semester_created', status, actor });
  return json({ semester: saved, status_changed: false });
}

async function closureSave({ body, deps }: Ctx): Promise<Response> {
  const c = (body.closure ?? {}) as Body;
  const bad: string[] = [];
  if (!isUuid(c.semester_id)) bad.push('semester_id');
  if (!ISO_DATE.test(String(c.starts_on ?? ''))) bad.push('starts_on');
  if (!ISO_DATE.test(String(c.ends_on ?? ''))) bad.push('ends_on');
  if (!bad.length && String(c.ends_on) < String(c.starts_on)) bad.push('ends_on');
  if (!CLOSURE_REASONS.includes(String(c.reason_type))) bad.push('reason_type');
  if (c.id !== undefined && c.id !== null && !isUuid(c.id)) bad.push('id');
  if (bad.length) return invalid(bad);

  const sem = await deps.db.select<{ starts_on: string; ends_on: string }>(
    'kids_semesters', `id=eq.${c.semester_id}&select=starts_on,ends_on`,
  );
  if (!sem.length) return errorResponse('not_found', 404);
  if (String(c.starts_on) < sem[0].starts_on || String(c.ends_on) > sem[0].ends_on) {
    return errorResponse('closure_outside_semester', 422, 'The dates must be inside the semester.');
  }
  // Invoiced enrolments keep their amounts (FR-004): only future quotes change.
  const row = {
    semester_id: c.semester_id,
    starts_on: c.starts_on,
    ends_on: c.ends_on,
    reason_type: c.reason_type,
    note: typeof c.note === 'string' && c.note.trim() ? c.note.trim() : null,
  };
  const [saved] = c.id
    ? await deps.db.update('kids_semester_closures', `id=eq.${c.id}`, row)
    : await deps.db.insert('kids_semester_closures', row);
  return json({ closure: saved });
}

async function closureDelete({ body, deps }: Ctx): Promise<Response> {
  if (!isUuid(body.closure_id)) return invalid(['closure_id']);
  await deps.db.remove('kids_semester_closures', `id=eq.${body.closure_id}`);
  return json({ deleted: true });
}

async function groupSave({ body, deps }: Ctx): Promise<Response> {
  const g = (body.group ?? {}) as Body;
  const bad: string[] = [];
  const name = typeof g.name === 'string' ? g.name.trim() : '';
  if (!name || name.length > 120) bad.push('name');
  const weekday = Number(g.weekday);
  if (!Number.isInteger(weekday) || weekday < 1 || weekday > 5) bad.push('weekday');
  if (!TIME.test(String(g.start_time ?? ''))) bad.push('start_time');
  if (!TIME.test(String(g.end_time ?? ''))) bad.push('end_time');
  const capacity = g.capacity === null || g.capacity === undefined || g.capacity === '' ? null : Number(g.capacity);
  if (capacity !== null && (!Number.isInteger(capacity) || capacity <= 0)) bad.push('capacity');
  if (g.id !== undefined && g.id !== null && !isUuid(g.id)) bad.push('id');
  if (bad.length) return invalid(bad);

  const duration = minutes(String(g.end_time)) - minutes(String(g.start_time));
  if (duration !== 60 && duration !== 90) {
    return errorResponse('group_duration_invalid', 422, 'A Kids group lasts 60 or 90 minutes.');
  }
  const row = {
    name,
    weekday,
    start_time: g.start_time,
    end_time: g.end_time,
    capacity,
    is_active: g.is_active !== false,
    program: 'kids',
    updated_at: new Date().toISOString(),
  };
  if (g.id) {
    const existing = await deps.db.select<{ program: string }>('groups', `id=eq.${g.id}&select=program`);
    if (!existing.length) return errorResponse('not_found', 404);
    if (existing[0].program !== 'kids') return errorResponse('not_a_kids_group', 409, 'Adult groups are edited elsewhere.');
    const [saved] = await deps.db.update('groups', `id=eq.${g.id}`, row);
    return json({ group: saved });
  }
  const [saved] = await deps.db.insert('groups', row);
  return json({ group: saved });
}

function groupIds(body: Body): string[] | null {
  const ids = body.group_ids;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 3 || !ids.every(isUuid)) return null;
  return ids as string[];
}

async function assign({ actor, body, deps }: Ctx): Promise<Response> {
  const ids = groupIds(body);
  if (!isUuid(body.enrolment_id) || !ids) return invalid(['enrolment_id', 'group_ids']);
  const result = await deps.db.rpc<Record<string, unknown>>('kids_admin_assign', {
    p_enrolment_id: body.enrolment_id,
    p_group_ids: ids,
    p_actor: actor,
  });
  let invoice: InvoiceOutcome = { issued: false, error: 'not_available' };
  if (deps.issueInvoiceAndNotify) {
    try {
      invoice = await deps.issueInvoiceAndNotify(body.enrolment_id);
    } catch (err) {
      // The assignment stays; the invoice is retried by kids-collection-run or "Retry invoice".
      invoice = { issued: false, error: (err as Error).name || 'invoice_failed' };
      deps.log?.({ event: 'kids_invoice_failed', enrolment_id: body.enrolment_id, error: invoice.error });
    }
  }
  return json({ assignment: result, invoice });
}

async function reassign({ actor, body, deps }: Ctx): Promise<Response> {
  const ids = groupIds(body);
  if (!isUuid(body.enrolment_id) || !ids) return invalid(['enrolment_id', 'group_ids']);
  const result = await deps.db.rpc('kids_admin_reassign', {
    p_enrolment_id: body.enrolment_id, p_group_ids: ids, p_reason: body.reason ?? null, p_actor: actor,
  });
  return json({ assignment: result });
}

async function changeProduct({ actor, body, deps }: Ctx): Promise<Response> {
  if (!isUuid(body.enrolment_id)) return invalid(['enrolment_id']);
  const result = await deps.db.rpc('kids_admin_change_product', {
    p_enrolment_id: body.enrolment_id,
    p_programme: body.programme,
    p_duration: Number(body.duration_minutes),
    p_days: Number(body.days_per_week),
    p_reason: body.reason ?? null,
    p_actor: actor,
  });
  return json({ result });
}

async function adjust({ actor, body, deps }: Ctx): Promise<Response> {
  const amount = Number(body.amount);
  if (!isUuid(body.enrolment_id) || !Number.isFinite(amount)) return invalid(['enrolment_id', 'amount']);
  const result = await deps.db.rpc('kids_admin_adjust', {
    p_enrolment_id: body.enrolment_id, p_amount: Math.round(amount * 100) / 100, p_reason: body.reason ?? null, p_actor: actor,
  });
  return json({ result });
}

async function cancel({ actor, body, deps }: Ctx): Promise<Response> {
  if (!isUuid(body.enrolment_id)) return invalid(['enrolment_id']);
  const result = await deps.db.rpc('kids_admin_cancel', {
    p_enrolment_id: body.enrolment_id, p_reason: body.reason ?? null, p_actor: actor,
  });
  return json({ result });
}

async function retryInvoice({ body, deps }: Ctx): Promise<Response> {
  if (!isUuid(body.enrolment_id)) return invalid(['enrolment_id']);
  if (!deps.issueInvoiceAndNotify) return errorResponse('not_available', 501);
  const rows = await deps.db.select<{ status: string }>('kids_enrolments', `id=eq.${body.enrolment_id}&select=status`);
  if (!rows.length) return errorResponse('not_found', 404);
  if (rows[0].status !== 'waiting_payment') return errorResponse('enrolment_not_assigned', 409);
  const invoice = await deps.issueInvoiceAndNotify(body.enrolment_id);
  return json({ invoice });
}

async function registrationPdf({ body, deps }: Ctx): Promise<Response> {
  if (!isUuid(body.registration_id)) return invalid(['registration_id']);
  const rows = await deps.db.select<{ pdf_path: string | null }>(
    'kids_registrations', `id=eq.${body.registration_id}&select=pdf_path`,
  );
  if (!rows.length) return errorResponse('not_found', 404);
  if (!rows[0].pdf_path) return errorResponse('pdf_missing', 409, 'The PDF has not been created yet.');
  const url = await deps.db.signedUrl('kids-registrations', rows[0].pdf_path, 600);
  return json({ url });
}

const ACTIONS: Record<string, (ctx: Ctx) => Promise<Response>> = {
  semester_save: semesterSave,
  closure_save: closureSave,
  closure_delete: closureDelete,
  group_save: groupSave,
  assign,
  reassign,
  change_product: changeProduct,
  adjust,
  cancel,
  retry_invoice: retryInvoice,
  registration_pdf: registrationPdf,
};

export function createKidsAdminHandler(deps: KidsAdminDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
    if (req.method !== 'POST') return errorResponse('method_not_allowed', 405);
    try {
      const userId = await deps.db.getUserId(bearer(req));
      if (!userId) return errorResponse('unauthenticated', 401);
      const profiles = await deps.db.select<{ role: string; is_active: boolean }>(
        'profiles', `id=eq.${userId}&select=role,is_active`,
      );
      if (profiles[0]?.role !== 'admin' || profiles[0]?.is_active !== true) {
        return errorResponse('forbidden', 403, 'Admin only.');
      }
      const body = (await req.json().catch(() => ({}))) as Body;
      const action = ACTIONS[String(body.action)];
      if (!action) return errorResponse('unknown_action', 400);
      return await action({ actor: userId, body, deps });
    } catch (err) {
      if (err instanceof RestError) {
        const code = err.code;
        if (SQL_CODES_422.has(code)) return errorResponse(code, 422);
        if (SQL_CODES_409.has(code)) return errorResponse(code, 409);
        if (code === 'enrolment_not_found') return errorResponse(code, 404);
        if (err.status === 409) return errorResponse('conflict', 409, 'This name or date is already used.');
      }
      deps.log?.({ event: 'unhandled_error', error: (err as Error).name });
      return errorResponse('internal_error', 500);
    }
  };
}
