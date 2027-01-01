import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONTENT, LANGUAGES } from './newContent';
import { TERMS } from './newTerms';
import { UI_LANGUAGE_ORDER, UI_STRINGS } from './uiStrings';

const texts = (value) => {
  if (typeof value === 'string') return [value];
  if (value && typeof value === 'object') return Object.values(value).flatMap(texts);
  return [];
};

// Every text of the trip screens is a quoted string that starts with a capital letter or a {value}.
const FOLDERS = ['src/components/trips', 'src/components/admin/trips'];
const FILES = [
  ...FOLDERS.flatMap((folder) => readdirSync(folder).filter((file) => !file.includes('.test.')).map((file) => `${folder}/${file}`)),
  'src/components/admin/TripManagementPanel.jsx',
  'src/pages/new-frontend/NewTripsPage.jsx',
  'src/pages/new-frontend/NewTripDetailPage.jsx',
  'src/lib/trips.js',
];
const NOT_TRANSLATED = /^(EN|ES|DE|FR|IT|T00:00:00Z|UTC|NFD|Trips fetch error:|Europe\/Zurich|WhatsApp|The group at La Ràpita|Adult players on court at La Ràpita|Players and coaches on the trip)$/;
const uiTexts = [...new Set(FILES.flatMap((file) =>
  [...readFileSync(file, 'utf8').matchAll(/'((?:[A-Z]|\{[a-z]+\}|min\. )[^'\n]*)'/g)].map((match) => match[1])))]
  .filter((text) => !NOT_TRANSLATED.test(text));

describe('trip texts', () => {
  it('has every text of the trip screens in the five languages, with the same values', () => {
    expect(uiTexts.length).toBeGreaterThan(150);
    expect(uiTexts.filter((text) => !UI_STRINGS[text])).toEqual([]);
    const values = (text) => (text.match(/\{[a-z]+\}/gi) || []).sort();
    for (const text of uiTexts) {
      expect(UI_STRINGS[text], text).toHaveLength(UI_LANGUAGE_ORDER.length);
      for (const translation of UI_STRINGS[text]) expect(values(translation), text).toEqual(values(text));
    }
  });

  it('no longer promises a hotel or the old prices (SC-007)', () => {
    for (const { code } of LANGUAGES) {
      const page = texts(CONTENT[code].trips).join('\n');
      const terms = texts(TERMS[code].sections[9]).join('\n');
      expect(`${page}\n${terms}`, code).not.toMatch(/890|845|350/);
      expect(page, code).toMatch(/Barcel/);
      expect(texts(TERMS[code]).join('\n'), code).not.toMatch(/hotel with breakfast|hotel con desayuno|Hotel mit Frühstück|hôtel avec petit-déjeuner|hotel con colazione/i);
    }
  });

  it('answers the practical questions and describes the journey in every language', () => {
    for (const { code } of LANGUAGES) {
      expect(CONTENT[code].trips.faq, code).toHaveLength(7);
      expect(CONTENT[code].trips.journey, code).toHaveLength(6);
    }
  });
});
