import { describe, expect, it } from 'vitest';
import { buildIcs, calendarEventForBooking, calendarEventForCamp, googleCalendarUrl, zurichToDate } from './calendar';

const NOW = new Date('2026-12-20T09:00:00Z');

describe('zurichToDate', () => {
  it('handles winter and summer time', () => {
    expect(zurichToDate('2026-12-21', '09:00').toISOString()).toBe('2026-12-21T08:00:00.000Z');
    expect(zurichToDate('2026-07-01', '09:00:00').toISOString()).toBe('2026-07-01T07:00:00.000Z');
  });
});

describe('calendarEventForBooking', () => {
  const booking = { id: 'b1', lesson_name: 'Private', booking_date: '2026-12-21', start_time: '09:00:00', end_time: '10:30:00', status: 'pending_payment', payment_status: 'pending' };
  it('builds a timed event in Swiss time', () => {
    const e = calendarEventForBooking(booking, NOW);
    expect(e.startsAt).toBe('2026-12-21T08:00:00.000Z');
    expect(e.endsAt).toBe('2026-12-21T09:30:00.000Z');
    expect(buildIcs(e, NOW)).toContain('DTSTART:20261221T080000Z');
  });
  it('uses the duration when there is no end time', () => {
    expect(calendarEventForBooking({ ...booking, end_time: null, duration_minutes: 90 }, NOW).endsAt).toBe('2026-12-21T09:30:00.000Z');
  });
  it('gives nothing for cancelled, untimed or past bookings', () => {
    expect(calendarEventForBooking({ ...booking, status: 'cancelled' }, NOW)).toBeNull();
    expect(calendarEventForBooking({ ...booking, start_time: null }, NOW)).toBeNull();
    expect(calendarEventForBooking({ ...booking, booking_date: '2026-12-01' }, NOW)).toBeNull();
  });
});

describe('calendarEventForCamp', () => {
  const reg = { id: 'c1', camp_name: 'Xmas camp', child_first_name: 'Lia', child_last_name: 'B', camp_start_date: '2026-12-29', camp_end_date: '2026-12-31', status: 'confirmed' };
  it('builds an all-day event over the camp days', () => {
    const e = calendarEventForCamp(reg, NOW);
    expect(e.title).toBe('Xmas camp – Lia B');
    const ics = buildIcs(e, NOW);
    expect(ics).toContain('DTSTART;VALUE=DATE:20261229');
    expect(ics).toContain('DTEND;VALUE=DATE:20270101');
    expect(googleCalendarUrl(e)).toContain('dates=20261229%2F20270101');
  });
  it('still shows on the last camp day, not after; never when cancelled', () => {
    expect(calendarEventForCamp({ ...reg, camp_end_date: '2026-12-20' }, NOW)).not.toBeNull();
    expect(calendarEventForCamp({ ...reg, camp_start_date: '2026-12-10', camp_end_date: '2026-12-19' }, NOW)).toBeNull();
    expect(calendarEventForCamp({ ...reg, status: 'cancelled' }, NOW)).toBeNull();
  });
});
