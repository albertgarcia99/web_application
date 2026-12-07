import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { PDFDocument } from 'https://esm.sh/pdf-lib@1.17.1';
import { ageOn, buildRegistrationPdf, pdfSafe, type RegistrationPdfInput, zurichDateTime } from './registration-pdf.ts';

const child = {
  first_name: 'Jörg', last_name: 'Müller', date_of_birth: '2018-05-04', school: 'Schule Villmergen',
  experience: 'none', other_sports: 'Fußball, natación, équitation', programme: 'padel_school',
  preferred_weekdays: [1, 3], duration_minutes: 60, days_per_week: 1,
  has_medical_info: true, medical_details: 'Asthma – Spray dabei', photo_video_consent: false,
};

function input(n: number, language = 'DE'): RegistrationPdfInput {
  return {
    language,
    guardian: {
      name: 'Anna Müller', relationship: 'mother', address: 'Bahnhofstrasse 1', postal_code_city: '5612 Villmergen',
      phone: '+41 79 000 00 00', email: 'anna@example.invalid', billing_address: 'Firma AG, Postfach, 8000 Zürich',
    },
    emergency: { name: 'Hans Müller', relationship: 'Grossvater', phone: '+41 79 111 11 11' },
    children: Array.from({ length: n }, (_, i) => ({ ...child, first_name: `${child.first_name} ${i + 1}` })),
    signed_name: 'Anna Müller',
    signed_place: 'Villmergen',
    signed_at: '2026-12-07T13:05:00Z',
    conditions_version: 'kids-2027-spring-v1',
  };
}

Deno.test('builds a PDF for one child with umlauts and accents', async () => {
  const bytes = await buildRegistrationPdf(input(1));
  assertEquals(new TextDecoder().decode(bytes.slice(0, 5)), '%PDF-');
  const doc = await PDFDocument.load(bytes);
  assert(doc.getPageCount() >= 1);
});

Deno.test('builds a PDF for three children in Italian', async () => {
  const one = await buildRegistrationPdf(input(1, 'IT'));
  const three = await buildRegistrationPdf(input(3, 'IT'));
  assert(three.length > one.length);
  const doc = await PDFDocument.load(three);
  assert(doc.getPageCount() >= 2);
});

Deno.test('text the standard font cannot draw is replaced, accents kept', () => {
  assertEquals(pdfSafe('Zürich – né 😀'), 'Zürich – né ?');
  assertEquals(pdfSafe('a\tb'), 'a b');
});

Deno.test('age and Zurich time', () => {
  assertEquals(ageOn('2018-05-04', '2026-12-07'), 8);
  assertEquals(ageOn('2018-12-08', '2026-12-07'), 7);
  assertEquals(zurichDateTime('2026-12-07T13:05:00Z'), '07.12.2026 14:05');
});
