import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { chf, KIDS_COPY, KIDS_LANGUAGES, kidsCopy, pickLanguage, swissDate } from './kids-copy.ts';

Deno.test('pickLanguage falls back to EN', () => {
  assertEquals(pickLanguage('de'), 'DE');
  assertEquals(pickLanguage('IT'), 'IT');
  assertEquals(pickLanguage('pt'), 'EN');
  assertEquals(pickLanguage(null), 'EN');
});

Deno.test('every language has the same keys and complete lists', () => {
  const en = KIDS_COPY.EN;
  for (const lang of KIDS_LANGUAGES) {
    const c = KIDS_COPY[lang];
    assertEquals(Object.keys(c.programmes).sort(), Object.keys(en.programmes).sort(), lang);
    assertEquals(Object.keys(c.experience).sort(), Object.keys(en.experience).sort(), lang);
    assertEquals(Object.keys(c.pdf).sort(), Object.keys(en.pdf).sort(), lang);
    assertEquals(c.pdf.accepted.length, 3, lang);
    assertEquals(c.conditions.length, en.conditions.length, lang);
    for (const v of Object.values(c.pdf)) assert(typeof v !== 'string' || v.length > 0, lang);
  }
});

Deno.test('conditions say there is no 48-hour rule and make-up needs a doctor', () => {
  assert(KIDS_COPY.EN.conditions.some((t) => t.includes('48-hour') && t.includes("doctor's certificate")));
  assert(KIDS_COPY.DE.conditions.some((t) => t.includes('48-Stunden') && t.includes('Arztzeugnis')));
});

Deno.test('emails escape HTML and use the right language', () => {
  const html = kidsCopy('IT').email.registrationParentHtml('<b>Anna</b>', 'Lea');
  assert(html.includes('&lt;b&gt;Anna&lt;/b&gt;'));
  assert(html.includes('Buongiorno'));
});

Deno.test('formatting helpers', () => {
  assertEquals(swissDate('2027-01-04'), '04.01.2027');
  assertEquals(swissDate(null), '');
  assertEquals(chf(382.5), '382.50');
  assertEquals(KIDS_COPY.DE.invoice.sessions(20, '25.00', 60, 1, '04.01.2027'),
    '20 Lektionen × CHF 25.00 (60 Min., 1 Tag/Woche, ab 04.01.2027)');
});
