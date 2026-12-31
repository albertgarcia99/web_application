import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/customSupabaseClient', () => ({ supabase: { rpc } }));

import {
  EMPTY_PERSON, TRIPS_TERMS_VERSION, activeParticipants, isMinorOn, levelValue, normalizePhone, participantsCsv, personErrors, personPayload,
  registerForTrip, slugify, swissToday, tripDefaults, tripErrorMessage, tripPaymentState,
} from '@/lib/trips';

const tx = (text, vars) => Object.entries(vars || {}).reduce((t, [k, v]) => t.replace(`{${k}}`, v), text);
const adult = { ...EMPTY_PERSON, first_name: ' Ana ', last_name: 'A', date_of_birth: '1990-01-01', phone: '079 123 45 67', playtomic_level: '3,5' };

describe('trip dates', () => {
  it('proposes dates and times, later matches in summer', () => {
    expect(tripDefaults('2027-04-20')).toEqual({
      departure_date: '2027-04-24', training_dates: ['2027-04-21', '2027-04-22', '2027-04-23'], training_start: '09:30', training_end: '11:30',
      match_start: '17:00', match_end: '18:30', decision_date: '2027-03-23', closing_date: '2027-04-06',
    });
    expect(tripDefaults('2027-07-13').match_start).toBe('19:00');
    expect(tripDefaults('2027-10-12').match_start).toBe('17:00');
  });

  it('counts the age on the first day', () => {
    expect(isMinorOn('2009-04-20', '2027-04-20')).toBe(false);
    expect(isMinorOn('2009-04-21', '2027-04-20')).toBe(true);
  });

  it('uses the Swiss day', () => {
    expect(swissToday(new Date('2027-01-01T23:30:00Z'))).toBe('2027-01-02');
  });
});

describe('people', () => {
  it('normalises phone numbers', () => {
    expect(normalizePhone('079 123 45 67')).toBe('+41791234567');
    expect(normalizePhone('0034 600-11-22-33')).toBe('+34600112233');
    expect(normalizePhone('+41 (79) 123 45 67')).toBe('+41791234567');
    expect(normalizePhone('12345')).toBeNull();
  });

  it('accepts an adult and prepares the data', () => {
    expect(personErrors(adult, '2027-04-20')).toEqual({});
    expect(personPayload(adult, '2027-04-20')).toMatchObject({ first_name: 'Ana', phone: '+41791234567', playtomic_level: 3.5, level_band: null, responsible_name: null });
  });

  it('asks for a responsible adult for a minor, and for a valid level', () => {
    const child = { ...adult, date_of_birth: '2015-01-01', phone: '', level_type: 'band' };
    expect(Object.keys(personErrors(child, '2027-04-20')).sort()).toEqual(['level', 'responsible_name', 'responsible_phone', 'responsible_stays']);
    expect(personErrors({ ...adult, playtomic_level: '8' }, '2027-04-20').level).toBeTruthy();
    expect(personErrors({ ...adult, playtomic_level: '' }, '2027-04-20').level).toBeTruthy();
  });

  it('sorts bands between levels', () => {
    expect(levelValue({ playtomic_level: '3.50' })).toBeGreaterThan(levelValue({ level_band: 'intermediate' }));
  });
});

describe('calls and errors', () => {
  beforeEach(() => rpc.mockReset());

  it('registers with the terms version and never sends a price', async () => {
    rpc.mockResolvedValue({ data: { id: 'r' }, error: null });
    await registerForTrip({ key: 'k', submissionKey: 's', participants: [], companions: [], language: 'DE' });
    const [name, args] = rpc.mock.calls[0];
    expect(name).toBe('trip_register');
    expect(args.p_terms_version).toBe(TRIPS_TERMS_VERSION);
    expect(JSON.stringify(args)).not.toMatch(/price|amount/);
  });

  it('shows how many places are left', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'not_enough_places', details: '3' } });
    const error = await registerForTrip({}).catch((e) => e);
    expect(tripErrorMessage(error, tx)).toBe('There are not enough places. Places left: 3.');
    expect(tripErrorMessage(new Error('duplicate key value'), tx)).toBe('Something went wrong. Please try again.');
  });

  it('makes a web address from the name', () => {
    expect(slugify('La Ràpita – April 2027')).toBe('la-rapita-april-2027');
  });
});

describe('payments and export', () => {
  const registration = {
    client_name: '=HYPERLINK("x")', client_email: 'a@example.test', cancelled_at: null, due_date: '2027-04-13', invoice: { status: 'issued' },
    participants: [{ id: '1', first_name: 'Ana;"A"', last_name: '@SUM(1)', date_of_birth: '1990-01-01', phone: '+41791234567', playtomic_level: '3.50', health_info: 'asthma' }],
  };
  const detail = { trip: { confirmed_at: '2027-01-01' }, registrations: [registration, { ...registration, cancelled_at: '2027-01-02' }] };

  it('knows the payment state', () => {
    expect(tripPaymentState(registration, '2027-04-13')).toBe('pending');
    expect(tripPaymentState(registration, '2027-04-14')).toBe('overdue');
    expect(tripPaymentState({ ...registration, invoice: null, trip: { is_confirmed: true } })).toBe('preparing');
    expect(tripPaymentState({ ...registration, invoice: null, trip: {} })).toBe('nothing_due');
  });

  it('exports active people without health information or formulas', () => {
    const csv = participantsCsv(detail, tx);
    expect(activeParticipants(detail)).toHaveLength(1);
    expect(csv.split('\r\n')).toHaveLength(2);
    expect(csv).not.toContain('asthma');
    expect(csv).toContain('"Ana;""A"""');
    for (const cell of csv.slice(1).split(/\r\n|";"/)) expect(cell.replace(/^"/, '')).not.toMatch(/^[=+\-@]/);
  });
});
