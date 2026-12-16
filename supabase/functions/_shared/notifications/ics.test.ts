import { assert, assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { buildIcs, googleCalendarUrl } from './ics.ts';

const NOW = new Date('2026-12-20T09:00:00Z');

Deno.test('timed event is written in UTC', () => {
  const ics = buildIcs({ uid: 'lesson-1', title: 'Private lesson', startsAt: '2026-12-21T08:00:00+00:00', endsAt: '2026-12-21T09:00:00+00:00' }, NOW);
  assertStringIncludes(ics, 'DTSTART:20261221T080000Z');
  assertStringIncludes(ics, 'DTEND:20261221T090000Z');
  assertStringIncludes(ics, 'UID:lesson-1@agcpadelacademy.com');
  assertStringIncludes(ics, 'SUMMARY:Private lesson');
  assert(ics.includes('\r\n'));
});

Deno.test('all-day event ends the day after the last day', () => {
  const ics = buildIcs({ uid: 'camp-1', title: 'Xmas camp, Lia', startDate: '2026-12-29', endDate: '2026-12-31', allDay: true }, NOW);
  assertStringIncludes(ics, 'DTSTART;VALUE=DATE:20261229');
  assertStringIncludes(ics, 'DTEND;VALUE=DATE:20270101');
  assertStringIncludes(ics, 'SUMMARY:Xmas camp\\, Lia');
});

Deno.test('long lines are folded', () => {
  const ics = buildIcs({ uid: 'x', title: 'T', description: 'a'.repeat(200), startsAt: '2026-12-21T08:00:00Z' }, NOW);
  for (const line of ics.split('\r\n')) assert(line.length <= 75);
});

Deno.test('google calendar link carries the dates', () => {
  const url = googleCalendarUrl({ uid: 'x', title: 'Camp', startDate: '2026-12-29', endDate: '2026-12-31', allDay: true });
  assertStringIncludes(url, 'dates=20261229%2F20270101');
  assertEquals(new URL(url).searchParams.get('text'), 'Camp');
});
