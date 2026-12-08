import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSupabase, makeChain } = vi.hoisted(() => {
  const makeChain = (result) => {
    const chain = {
      select: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      gte: vi.fn(() => chain),
      lt: vi.fn(() => chain),
      order: vi.fn(() => chain),
      maybeSingle: vi.fn(() => chain),
      then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
    };
    return chain;
  };
  const mockSupabase = {
    from: vi.fn(),
    rpc: vi.fn(),
    auth: { getSession: vi.fn(), getUser: vi.fn() },
    functions: { invoke: vi.fn() },
    storage: { from: vi.fn() },
  };
  return { mockSupabase, makeChain };
});

vi.mock('@/lib/customSupabaseClient', () => ({ supabase: mockSupabase }));

import {
  KidsError,
  adjustEnrolment,
  ageOn,
  ageThisYear,
  allowedProducts,
  buildKidsCsv,
  buildRegistrationPayload,
  displayStatus,
  emptyChild,
  emptyRegistration,
  groupDuration,
  isProductAllowed,
  listKidsGroups,
  listMyKidsEnrolments,
  myRegistrationPdf,
  nextSemesterFor,
  setContinuation,
  mapKidsError,
  programmeAgeMismatch,
  purchase,
  quotePreview,
  submitRegistration,
  summarizeCalendar,
  validateRegistration,
} from '@/lib/kids';

beforeEach(() => vi.clearAllMocks());

function validForm() {
  const form = emptyRegistration({ first_name: 'Anna', last_name: 'Muster', email: 'anna@example.ch', phone: '+41 79 1', address: 'Weg 1', postal_code: '5612', city: 'Villmergen' });
  form.guardian.relationship = 'mother';
  form.emergency = { name: 'Oma', relationship: 'grandmother', phone: '+41 79 2' };
  form.children = [{
    ...emptyChild(),
    first_name: 'Lea', last_name: 'Muster', date_of_birth: '2018-05-04', experience: 'none',
    programme: 'padel_school', duration_minutes: 60, days_per_week: 1,
    has_medical_info: false, photo_video_consent: true, preferred_weekdays: [3, 1, 3],
  }];
  form.accepted = { correct_and_authorised: true, conditions: true, photo_choice: true };
  form.signature = { name: 'Anna Muster', place: 'Villmergen' };
  return form;
}

describe('programme rules (FR-005a)', () => {
  it('allows only 60 min and 1–2 days for younger programmes', () => {
    expect(allowedProducts('padel_school')).toEqual({ durations: [60], days: [1, 2] });
    expect(isProductAllowed('padel_school', 90, 1)).toBe(false);
    expect(isProductAllowed('mini_padel', 60, 3)).toBe(false);
    expect(isProductAllowed('baby_padel', 60, 2)).toBe(true);
  });

  it('allows 90 min and 3 days for Pre-Competition and Competition Team', () => {
    expect(isProductAllowed('competition_team', 90, 3)).toBe(true);
    expect(isProductAllowed('junior_pre_competition', 90, 2)).toBe(true);
    expect(allowedProducts('unknown')).toEqual({ durations: [], days: [] });
  });
});

describe('age', () => {
  it('computes whole years and warns softly when it does not match', () => {
    expect(ageOn('2018-05-04', '2027-01-04')).toBe(8);
    expect(ageOn('2018-01-04', '2027-01-04')).toBe(9);
    expect(ageOn('bad', '2027-01-04')).toBeNull();
    expect(ageThisYear('2018-12-31', '2027-01-04')).toBe(9);
    expect(ageThisYear('bad', '2027-01-04')).toBeNull();
    expect(programmeAgeMismatch('mini_padel', 8)).toBe(false);
    expect(programmeAgeMismatch('padel_school', 9)).toBe(false);
    expect(programmeAgeMismatch('padel_school', 11)).toBe(true);
    expect(programmeAgeMismatch('junior_development', 11)).toBe(false);
    expect(programmeAgeMismatch('baby_padel', 8)).toBe(true);
    expect(programmeAgeMismatch('level_assessment', 15)).toBe(false);
  });
});

describe('validateRegistration', () => {
  it('accepts a complete form', () => {
    expect(validateRegistration(validForm())).toEqual({ valid: true, errors: {} });
  });

  it('requires the three boxes, the signature and the medical/photo choices', () => {
    const form = validForm();
    form.accepted.conditions = false;
    form.signature.place = ' ';
    form.children[0].has_medical_info = true;
    form.children[0].photo_video_consent = null;
    const { valid, errors } = validateRegistration(form);
    expect(valid).toBe(false);
    expect(errors).toMatchObject({
      'accepted.conditions': 'required',
      'signature.place': 'required',
      'children.0.medical_details': 'required',
      'children.0.photo_video_consent': 'required',
    });
  });

  it('refuses a product the programme does not allow and more than three children', () => {
    const form = validForm();
    form.children[0].duration_minutes = 90;
    form.children.push({ ...form.children[0] }, { ...form.children[0] }, { ...form.children[0] });
    const { errors } = validateRegistration(form);
    expect(errors['children.0.product']).toBe('product_not_allowed');
    expect(errors.children).toBe('too_many_children');
  });

  it('keeps preferred days optional', () => {
    const form = validForm();
    form.children[0].preferred_weekdays = [];
    expect(validateRegistration(form).valid).toBe(true);
  });
});

describe('buildRegistrationPayload', () => {
  it('trims, normalises the language and sorts preferred days', () => {
    const payload = buildRegistrationPayload(validForm(), 'it');
    expect(payload.language).toBe('IT');
    expect(payload.children[0].preferred_weekdays).toEqual([1, 3]);
    expect(payload.children[0].medical_details).toBeNull();
    expect(payload.guardian.billing_address).toBeNull();
    expect(payload.conditions_version).toBe('kids-2027-spring-v1');
    expect(buildRegistrationPayload(validForm(), 'xx').language).toBe('EN');
  });
});

describe('server calls', () => {
  it('sends only child and start week to the quote and the purchase', async () => {
    mockSupabase.rpc.mockResolvedValue({ data: { items: [] }, error: null });
    await quotePreview('s1', [{ child_id: 'c1', start_week: '2027-01-04', estimated_total: 1 }]);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('kids_quote_preview', {
      p_semester_id: 's1', p_items: [{ child_id: 'c1', start_week: '2027-01-04' }],
    });
    await purchase('r1', 's1', [{ child_id: 'c1', start_week: '2027-01-04', total: 5 }]);
    expect(mockSupabase.rpc).toHaveBeenLastCalledWith('kids_purchase', {
      p_registration_id: 'r1', p_semester_id: 's1', p_items: [{ child_id: 'c1', start_week: '2027-01-04' }],
    });
  });

  it('maps database error codes', async () => {
    mockSupabase.rpc.mockResolvedValue({ data: null, error: { message: 'child_already_enrolled', code: 'P0001' } });
    await expect(quotePreview('s1', [])).rejects.toMatchObject({ code: 'child_already_enrolled' });
    expect(mapKidsError({ message: 'whatever' }).code).toBe('unknown');
    expect(mapKidsError(new KidsError('forbidden')).code).toBe('forbidden');
  });

  it('calls the registration Edge Function with the session token', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({ data: { session: { access_token: 't' } } });
    mockSupabase.functions.invoke.mockResolvedValue({ data: { registration_id: 'r1' }, error: null });
    const res = await submitRegistration({ language: 'DE' });
    expect(res.registration_id).toBe('r1');
    expect(mockSupabase.functions.invoke).toHaveBeenCalledWith('kids-submit-registration', {
      headers: { Authorization: 'Bearer t' }, body: { language: 'DE' },
    });
  });

  it('returns the Edge Function error code', async () => {
    mockSupabase.auth.getSession.mockResolvedValue({ data: { session: { access_token: 't' } } });
    mockSupabase.functions.invoke.mockResolvedValue({
      data: null,
      error: { message: 'non-2xx', context: { json: async () => ({ error: 'product_not_allowed', message: 'no' }) } },
    });
    await expect(adjustEnrolment('e1', 5, 'x')).rejects.toMatchObject({ code: 'product_not_allowed' });
  });

  it('lists only Kids groups', async () => {
    const chain = makeChain({ data: [{ id: 'g1' }], error: null });
    mockSupabase.from.mockReturnValue(chain);
    await listKidsGroups();
    expect(mockSupabase.from).toHaveBeenCalledWith('groups');
    expect(chain.eq).toHaveBeenCalledWith('program', 'kids');
  });
});

describe('calendar and display helpers', () => {
  it('counts sessions per weekday and lists excluded dates', () => {
    const rows = [
      { day: '2027-01-04', weekday: 1, is_teaching: true },
      { day: '2027-01-05', weekday: 2, is_teaching: true },
      { day: '2027-03-29', weekday: 1, is_teaching: false, reason_type: 'school_free_day', note: 'Ostermontag' },
    ];
    const { sessions, excluded } = summarizeCalendar(rows);
    expect(sessions).toEqual({ 1: 1, 2: 1, 3: 0, 4: 0, 5: 0 });
    expect(excluded).toHaveLength(1);
  });

  it('derives ended from the semester end', () => {
    expect(displayStatus({ status: 'active', semester: { ends_on: '2027-07-02' } }, '2027-07-03')).toBe('ended');
    expect(displayStatus({ status: 'active', semester: { ends_on: '2027-07-02' } }, '2027-07-02')).toBe('active');
  });

  it('computes group duration', () => {
    expect(groupDuration({ start_time: '16:00:00', end_time: '17:30:00' })).toBe(90);
  });
});

describe('buildKidsCsv', () => {
  it('writes UTF-8 BOM, semicolons and quotes text with separators or line breaks', () => {
    const csv = buildKidsCsv([{
      registered_at: '2026-12-07', child_first_name: 'Jörg', child_last_name: 'Müller; Sohn',
      other_sports: 'Fussball\nSchwimmen', school: 'Schule "Hof"', preferred_weekdays: [1, 3],
      has_medical_info: false, registered_programme: 'padel_school',
    }]);
    expect(csv.startsWith('﻿')).toBe(true);
    const [header, line] = csv.slice(1).split('\r\n');
    expect(header.split(';')[0]).toBe('Registered / Angemeldet');
    expect(line).toContain('Jörg');
    expect(line).toContain('"Müller; Sohn"');
    expect(line).toContain('"Fussball\nSchwimmen"');
    expect(line).toContain('"Schule ""Hof"""');
    expect(line).toContain('Mo Mi');
    expect(line).toContain('padel_school');
    expect(line).toContain('no / nein');
  });
});

describe('parent profile (US4/US5)', () => {
  it('lists only the signed-in parent enrolments with PDF and invoices', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'p1' } } });
    const chain = makeChain({ data: [{ id: 'e1' }], error: null });
    mockSupabase.from.mockReturnValue(chain);
    expect(await listMyKidsEnrolments()).toEqual([{ id: 'e1' }]);
    expect(chain.eq).toHaveBeenCalledWith('parent_id', 'p1');
    const select = chain.select.mock.calls[0][0];
    expect(select).toContain('pdf_path');
    expect(select).toContain('kids_enrolments_invoice_document_id_fkey');
    expect(select).toContain('kids_enrolments_late_fee_document_id_fkey');
    expect(select).not.toContain('club_share');
  });

  it('returns nothing when signed out', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    expect(await listMyKidsEnrolments()).toEqual([]);
    expect(mockSupabase.from).not.toHaveBeenCalled();
  });

  it('signs the registration PDF for ten minutes', async () => {
    const createSignedUrl = vi.fn().mockResolvedValue({ data: { signedUrl: 'https://x/y' }, error: null });
    mockSupabase.storage.from.mockReturnValue({ createSignedUrl });
    expect(await myRegistrationPdf('p1/r1.pdf')).toBe('https://x/y');
    expect(mockSupabase.storage.from).toHaveBeenCalledWith('kids-registrations');
    expect(createSignedUrl).toHaveBeenCalledWith('p1/r1.pdf', 600);
    await expect(myRegistrationPdf(null)).rejects.toMatchObject({ code: 'pdf_missing' });
  });

  it('switches continuation through the RPC', async () => {
    mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
    await setContinuation('e1', 0);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('kids_set_continuation', { p_enrolment_id: 'e1', p_continues: false });
  });

  it('offers the next open semester the child is not enrolled in', () => {
    const open = [{ id: 's1', name: 'Spring 2027' }, { id: 's2', name: 'Autumn 2027' }];
    const enrolments = [{ child_id: 'c1', semester_id: 's1', status: 'active' }, { child_id: 'c2', semester_id: 's1', status: 'cancelled' }];
    expect(nextSemesterFor('c1', enrolments, open)?.id).toBe('s2');
    expect(nextSemesterFor('c2', enrolments, open)?.id).toBe('s1');
    expect(nextSemesterFor('c1', enrolments, [open[0]])).toBeNull();
  });
});
