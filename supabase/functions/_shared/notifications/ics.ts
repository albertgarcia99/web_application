/**
 * Calendar file (.ics) and Google Calendar link for reminders (feature 018).
 * Timed events are written in UTC; all-day events use dates (end exclusive).
 * The website has the same builder in src/lib/calendar.js.
 */

export interface CalendarEvent {
  uid: string;
  title: string;
  description?: string | null;
  location?: string | null;
  /** Timed event: ISO instants. */
  startsAt?: string | null;
  endsAt?: string | null;
  /** All-day event: YYYY-MM-DD, both inclusive. */
  startDate?: string | null;
  endDate?: string | null;
  allDay?: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');

function utcStamp(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

function dateStamp(ymd: string, plusDays = 0): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + plusDays));
  return `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}`;
}

function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Folds lines longer than 75 octets (RFC 5545 §3.1), approximated by characters. */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ` ${rest.slice(74)}`;
  }
  out.push(rest);
  return out.join('\r\n');
}

function isAllDay(e: CalendarEvent): boolean {
  return Boolean(e.allDay && e.startDate);
}

export function buildIcs(e: CalendarEvent, now: Date = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AGC Padel Academy//Reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.uid}@agcpadelacademy.com`,
    `DTSTAMP:${utcStamp(now.toISOString())}`,
  ];
  if (isAllDay(e)) {
    lines.push(`DTSTART;VALUE=DATE:${dateStamp(e.startDate!)}`);
    lines.push(`DTEND;VALUE=DATE:${dateStamp(e.endDate || e.startDate!, 1)}`);
  } else {
    lines.push(`DTSTART:${utcStamp(e.startsAt!)}`);
    lines.push(`DTEND:${utcStamp(e.endsAt || e.startsAt!)}`);
  }
  lines.push(`SUMMARY:${escapeText(e.title)}`);
  if (e.description) lines.push(`DESCRIPTION:${escapeText(e.description)}`);
  if (e.location) lines.push(`LOCATION:${escapeText(e.location)}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

export function googleCalendarUrl(e: CalendarEvent): string {
  const dates = isAllDay(e)
    ? `${dateStamp(e.startDate!)}/${dateStamp(e.endDate || e.startDate!, 1)}`
    : `${utcStamp(e.startsAt!)}/${utcStamp(e.endsAt || e.startsAt!)}`;
  const params = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates });
  if (e.description) params.set('details', e.description);
  if (e.location) params.set('location', e.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
