import { describe, expect, it } from 'vitest';
import { LANGUAGES } from './newContent';
import { TERMS, termsFor } from './newTerms';

const shape = (value) => {
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, shape(value[key])]));
  }
  return typeof value;
};

const allText = (value) => {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(allText);
  if (value && typeof value === 'object') return Object.values(value).flatMap(allText);
  return [];
};

describe('New frontend terms and conditions', () => {
  it('has the terms in every site language, with the same sections', () => {
    const english = shape(TERMS.EN);
    for (const lang of LANGUAGES) {
      expect(shape(TERMS[lang.code]), lang.code).toEqual(english);
    }
  });

  it('names the legal entity, its UID and no card payments provider', () => {
    for (const lang of LANGUAGES) {
      const text = allText(TERMS[lang.code]).join('\n');
      expect(text, lang.code).toContain('CAG Padel Academy GmbH');
      expect(text, lang.code).toContain('CHE-418.847.972');
      expect(text, lang.code).not.toMatch(/stripe/i);
    }
  });

  it('closes every bold marker', () => {
    for (const lang of LANGUAGES) {
      for (const line of allText(TERMS[lang.code])) {
        expect((line.match(/\*\*/g) || []).length % 2, `${lang.code}: ${line}`).toBe(0);
      }
    }
  });

  it('falls back to English for an unknown language', () => {
    expect(termsFor('XX')).toBe(TERMS.EN);
  });
});
