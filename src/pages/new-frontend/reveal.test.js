import { describe, expect, it } from 'vitest';
import { REVEAL_CSS, fromRight, hasEntered, staggerDelay, startReveal } from './reveal';

describe('staggerDelay', () => {
  it('cascades in small steps and stops growing', () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(1)).toBe(80);
    expect(staggerDelay(6)).toBe(480);
    expect(staggerDelay(20)).toBe(480);
    expect(staggerDelay(-3)).toBe(0);
  });
});

describe('hasEntered', () => {
  it('is true once the top passes 92 % of the window', () => {
    expect(hasEntered(500, 800, 1000)).toBe(true);
    expect(hasEntered(950, 1200, 1000)).toBe(false);
    expect(hasEntered(-400, -10, 1000)).toBe(false);
  });
});

describe('fromRight', () => {
  it('alternates left and right by the order among siblings', () => {
    const parent = { children: [] };
    const items = [0, 1, 2, 3].map(() => ({ parentElement: parent }));
    parent.children = items;
    expect(items.map(fromRight)).toEqual([false, true, false, true]);
  });
});

describe('REVEAL_CSS', () => {
  it('slides without any blur', () => {
    expect(REVEAL_CSS).not.toContain('blur');
  });

  it('turns itself off for visitors who ask for reduced motion', () => {
    expect(REVEAL_CSS).toContain('prefers-reduced-motion: reduce');
  });
});

describe('startReveal', () => {
  it('does nothing when the visitor asks for reduced motion', () => {
    const win = { matchMedia: () => ({ matches: true }) };
    const stop = startReveal({ doc: { head: {} }, win, root: {}, selector: 'p' });
    expect(typeof stop).toBe('function');
    stop();
  });
});
