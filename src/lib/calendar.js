// "Add to my calendar" (feature 018): a calendar file (.ics) built in the browser
// and a Google Calendar link, for lesson bookings and camp registrations.
// The reminder emails use the same format (supabase/functions/_shared/notifications/ics.ts).

const pad = (n) => String(n).padStart(2, '0');
const TIME_ZONE = 'Europe/Zurich';

/** Swiss local date (YYYY-MM-DD) and time (HH:MM[:SS]) → Date (the real instant). */
export function zurichToDate(ymd, hm) {
  const [y, m, d] = ymd.split('-').map(Number);
  const [hh, mm] = String(hm).split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: TIME_ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(new Date(guess)).map((p) => [p.type, p.value]),
  );
  const shown = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  return new Date(guess - (shown - guess));
}

const todayYmd = (now) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(now).map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
};

const isCancelled = (record) => record?.status === 'cancelled' || record?.payment_status === 'cancelled';

/** Event for a lesson booking with a date and time that has not ended; otherwise null. */
export function calendarEventForBooking(booking, now = new Date()) {
  if (!booking?.booking_date || !booking?.start_time || isCancelled(booking)) return null;
  const start = zurichToDate(booking.booking_date, booking.start_time);
  const end = booking.end_time && booking.end_time > booking.start_time
    ? zurichToDate(booking.booking_date, booking.end_time)
    : new Date(start.getTime() + (Number(booking.duration_minutes) || 60) * 60000);
  if (end <= now) return null;
  return {
    uid: `lesson-${booking.id}`,
    title: `${booking.lesson_name || 'Lesson'} – AGC Padel Academy`,
    description: 'AGC Padel Academy',
    startsAt: start.toISOString(),
    endsAt: end.toISOString(),
  };
}

/** All-day event over the camp days, unless cancelled or over; otherwise null. */
export function calendarEventForCamp(registration, now = new Date()) {
  if (!registration?.camp_start_date || isCancelled(registration)) return null;
  const endDate = registration.camp_end_date || registration.camp_start_date;
  if (endDate < todayYmd(now)) return null;
  const child = [registration.child_first_name, registration.child_last_name].filter(Boolean).join(' ');
  return {
    uid: `camp-${registration.id}`,
    title: child ? `${registration.camp_name} – ${child}` : registration.camp_name,
    description: registration.camp_schedule_text || 'AGC Padel Academy',
    startDate: registration.camp_start_date,
    endDate,
    allDay: true,
  };
}

function utcStamp(iso) {
  const d = new Date(iso);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

function dateStamp(ymd, plusDays = 0) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + plusDays));
  return `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}`;
}

const escapeText = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

function fold(line) {
  const out = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ` ${rest.slice(74)}`;
  }
  out.push(rest);
  return out.join('\r\n');
}

export function buildIcs(event, now = new Date()) {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AGC Padel Academy//Website//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${event.uid}@agcpadelacademy.com`, `DTSTAMP:${utcStamp(now.toISOString())}`,
  ];
  if (event.allDay) {
    lines.push(`DTSTART;VALUE=DATE:${dateStamp(event.startDate)}`, `DTEND;VALUE=DATE:${dateStamp(event.endDate || event.startDate, 1)}`);
  } else {
    lines.push(`DTSTART:${utcStamp(event.startsAt)}`, `DTEND:${utcStamp(event.endsAt || event.startsAt)}`);
  }
  lines.push(`SUMMARY:${escapeText(event.title)}`);
  if (event.description) lines.push(`DESCRIPTION:${escapeText(event.description)}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

export function googleCalendarUrl(event) {
  const dates = event.allDay
    ? `${dateStamp(event.startDate)}/${dateStamp(event.endDate || event.startDate, 1)}`
    : `${utcStamp(event.startsAt)}/${utcStamp(event.endsAt || event.startsAt)}`;
  const params = new URLSearchParams({ action: 'TEMPLATE', text: event.title, dates });
  if (event.description) params.set('details', event.description);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** Downloads (or, on phones, opens) the calendar file. */
export function downloadIcs(event) {
  const blob = new Blob([buildIcs(event)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'agc-padel.ics';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
