import { describe, expect, it } from 'vitest';
import { HOME_STRINGS } from './homeStrings';
import { nextText, translateHomeText } from './homeTranslate';

describe('HOME_STRINGS', () => {
  it('has four non-empty translations for every text', () => {
    for (const [english, row] of Object.entries(HOME_STRINGS)) {
      expect(row, english).toHaveLength(4);
      row.forEach((text) => expect(text.trim(), english).not.toBe(''));
    }
  });
});

describe('translateHomeText', () => {
  it('translates known texts and keeps English as is', () => {
    expect(translateHomeText('Little players.', 'ES')).toBe('Pequeños jugadores.');
    expect(translateHomeText('Little players.', 'DE')).toBe('Kleine Spieler.');
    expect(translateHomeText('Little players.', 'EN')).toBe('Little players.');
  });

  it('leaves unknown texts unchanged', () => {
    expect(translateHomeText('agcpadelacademy@gmail.com', 'FR')).toBe('agcpadelacademy@gmail.com');
  });

  it('translates photo descriptions that end with the academy name', () => {
    expect(translateHomeText('Academy life — AGC Padel Academy', 'IT')).toBe('Vita in accademia — AGC Padel Academy');
    expect(translateHomeText('Camps & Trips — AGC Padel Academy', 'ES')).toBe('Campus y viajes — AGC Padel Academy');
  });
});

describe('nextText', () => {
  it('keeps the spaces around a translated text', () => {
    expect(nextText(undefined, '  On court\n', 'FR')).toEqual({ en: '  On court\n', out: '  Sur le terrain\n' });
  });

  it('switches between languages from the English original', () => {
    const es = nextText(undefined, 'The group', 'ES');
    expect(es.out).toBe('El grupo');
    const de = nextText(es, es.out, 'DE');
    expect(de).toEqual({ en: 'The group', out: 'Die Gruppe' });
    expect(nextText(de, de.out, 'EN').out).toBe('The group');
  });

  it('takes a text changed by the page script as the new original', () => {
    const es = nextText(undefined, 'Five forms. Pick one.', 'ES');
    const changed = nextText(es, 'On court', 'ES');
    expect(changed).toEqual({ en: 'On court', out: 'En la pista' });
  });
});
