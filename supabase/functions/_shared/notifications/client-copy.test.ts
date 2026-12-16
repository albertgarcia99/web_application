import { assert, assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { clothingNoticeEmail, formatTime, lang, reminderEmail, welcomeEmail, type ReminderItem } from './client-copy.ts';

const LESSON: ReminderItem = {
  kind: 'lesson', subject_id: 'b1', first_name: 'Ana', language: 'ES', title: 'Clase privada',
  child_name: null, starts_at: '2026-12-21T08:00:00+00:00', ends_at: '2026-12-21T09:00:00+00:00',
  start_date: '2026-12-21', end_date: '2026-12-21', schedule_text: null, practical_info: null,
};

Deno.test('lesson reminder in Spanish, in Swiss time', () => {
  const e = reminderEmail(LESSON, 'https://calendar.google.com/x');
  assertStringIncludes(e.subject, 'Recordatorio: Clase privada');
  assertStringIncludes(e.html, 'Hola Ana:');
  assertStringIncludes(e.html, '09:00–10:00');
  assertStringIncludes(e.html, 'lunes, 21 de diciembre de 2026');
  assertStringIncludes(e.html, 'https://calendar.google.com/x');
});

Deno.test('camp reminder shows child, dates, schedule and practical info, escaped', () => {
  const e = reminderEmail({
    ...LESSON, kind: 'camp', language: 'FR', title: 'Camp <Noël>', child_name: 'Lia B',
    start_date: '2026-12-29', end_date: '2026-12-31', schedule_text: '9h–16h', practical_info: 'Eau\nRaquette',
  }, 'g');
  assertStringIncludes(e.subject, 'Rappel : Camp <Noël> (Lia B), 29 décembre 2026');
  assertStringIncludes(e.html, 'Camp &lt;Noël&gt;');
  assertStringIncludes(e.html, '29 décembre 2026 – 31 décembre 2026');
  assertStringIncludes(e.html, 'Eau<br>Raquette');
});

Deno.test('unknown language falls back to German', () => {
  assertEquals(lang('xx'), 'DE');
  assertEquals(lang(null), 'DE');
  assertStringIncludes(welcomeEmail(null, 'xx').html, 'Hallo');
});

Deno.test('welcome and clothing notice in every language', () => {
  for (const code of ['EN', 'ES', 'DE', 'FR', 'IT']) {
    const w = welcomeEmail('Ben', code);
    assert(w.subject.includes('AGC Padel Academy'));
    assertStringIncludes(w.html, 'https://agcpadelacademy.com/new');
    const c = clothingNoticeEmail('Ben', code, 'Jan 27');
    assertStringIncludes(c.subject, 'Jan 27');
    assertStringIncludes(c.html, 'https://agcpadelacademy.com/new/clothing');
  }
});

Deno.test('summer time is respected', () => {
  assertEquals(formatTime('2026-07-01T08:00:00Z'), '10:00');
  assertEquals(formatTime('2026-12-01T08:00:00Z'), '09:00');
});
