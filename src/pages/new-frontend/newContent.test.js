import { describe, expect, it } from 'vitest';
import { boldParts, CONTENT, contentFor, DEFAULT_LANGUAGE, LANGUAGES, META, metaFor } from './newContent';

const shape = (value) => {
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, shape(value[key])]));
  }
  return typeof value;
};

describe('New frontend academy copy', () => {
  it('offers the five site languages', () => {
    expect(LANGUAGES.map((lang) => lang.code)).toEqual(['EN', 'ES', 'DE', 'FR', 'IT']);
    expect(Object.keys(CONTENT).sort()).toEqual(['DE', 'EN', 'ES', 'FR', 'IT']);
  });

  it('keeps the same keys, sections and table sizes in every language', () => {
    const english = shape(CONTENT.EN);
    for (const lang of LANGUAGES) {
      expect(shape(CONTENT[lang.code]), lang.code).toEqual(english);
    }
  });

  it('falls back to English for an unknown language', () => {
    expect(contentFor('XX')).toBe(CONTENT[DEFAULT_LANGUAGE]);
  });

  it('shows the same kids prices in every language', () => {
    for (const lang of LANGUAGES) {
      const prices = contentFor(lang.code).kids.sections.find((section) => section.table?.head.length === 3);
      expect(prices.table.rows.map((row) => row.slice(1)), lang.code).toEqual([
        ['CHF 25.00', 'CHF 37.50'],
        ['CHF 22.50', 'CHF 35.00'],
        ['CHF 20.00', 'CHF 32.50'],
      ]);
    }
  });

  it('closes every bold marker', () => {
    const texts = [];
    const collect = (value) => {
      if (typeof value === 'string') texts.push(value);
      else if (value && typeof value === 'object') Object.values(value).forEach(collect);
    };
    collect(CONTENT);
    for (const text of texts) {
      expect(text.split('**').length % 2, text).toBe(1);
    }
  });

  it('splits bold text', () => {
    expect(boldParts('Pay **once per semester**, by invoice.')).toEqual([
      { text: 'Pay ', bold: false },
      { text: 'once per semester', bold: true },
      { text: ', by invoice.', bold: false },
    ]);
  });
  it('has a tab title and description in every language, without the old concept text', () => {
    for (const lang of LANGUAGES) {
      const meta = metaFor(lang.code);
      expect(meta.title, lang.code).toMatch(/^AGC Padel Academy — /);
      expect(meta.description.length, lang.code).toBeGreaterThan(40);
      expect(`${meta.title} ${meta.description}`, lang.code).not.toMatch(/concept|— New$/);
    }
    expect(metaFor('XX')).toBe(META.EN);
  });
});
