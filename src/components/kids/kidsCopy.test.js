import { describe, expect, it } from 'vitest';
import { KIDS_UI_LANGUAGES, kidsUi } from '@/components/kids/kidsCopy';

describe('kidsUi', () => {
  it('has the same keys in every language', () => {
    const keys = Object.keys(kidsUi('EN')).sort();
    for (const lang of KIDS_UI_LANGUAGES) {
      const t = kidsUi(lang);
      expect(Object.keys(t).sort()).toEqual(keys);
      expect(Object.keys(t.programmes)).toHaveLength(7);
      expect(Object.keys(t.experiences)).toHaveLength(5);
      expect(t.conditionsList).toHaveLength(6);
      for (const [k, v] of Object.entries(t)) {
        if (typeof v === 'string') expect(v.length, `${lang}.${k}`).toBeGreaterThan(0);
      }
    }
  });

  it('has the same profile texts in every language, with the semester placeholder', () => {
    const keys = Object.keys(kidsUi('EN').profile).sort();
    for (const lang of KIDS_UI_LANGUAGES) {
      const p = kidsUi(lang).profile;
      expect(Object.keys(p).sort()).toEqual(keys);
      expect(p.enrolFor).toContain('{semester}');
      for (const [k, v] of Object.entries(p)) expect(v.length, `${lang}.profile.${k}`).toBeGreaterThan(0);
    }
  });

  it('falls back to English', () => {
    expect(kidsUi('pt').lang).toBe('EN');
    expect(kidsUi('de').submit).toBe('Anmeldung senden');
  });
});
