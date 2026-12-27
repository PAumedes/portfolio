import { describe, expect, it } from 'vitest';
import { flatPaper } from '../../src/domain/paper';
import { UPRIGHT } from '../../src/web/screens';
import { Theme } from '../../src/web/theme';
import { colour, photo } from '../support/builders';

/** The declarations of the class `name`, outside any media rule. */
const ruleOf = (theme: Theme, name: string) =>
  new RegExp(`(?<!\\{)\\.${name}\\{([^}]*)\\}`).exec(theme.css())?.[1];

const look = (hex: string) => ({ paper: flatPaper(colour(hex)), ink: colour('#000000') });

describe('Theme', () => {
  it('cuts the strip of each segment out of the screen', () => {
    const theme = new Theme();
    const strips = [0, 1, 3].map((index) => ruleOf(theme, theme.segment(index, 4)));

    expect(strips).toEqual([
      '--left:0.000%;--right:75.000%',
      '--left:25.000%;--right:50.000%',
      '--left:75.000%;--right:0.000%',
    ]);
  });

  it('puts what differs on upright screens in a rule for them', () => {
    const theme = new Theme();
    const name = theme.look(look('#111111'), look('#222222'));

    expect(ruleOf(theme, name)).toContain('background:#111111');
    expect(theme.css()).toContain(
      `@media ${UPRIGHT}{.${name}{background:#222222;color:#000000;--quiet:1}}`,
    );
  });

  it('has no rule for upright screens where nothing differs', () => {
    const theme = new Theme();
    theme.look(look('#111111'));
    theme.photo(photo('a'));

    expect(theme.css()).not.toContain('@media');
  });

  it('counts the letters of the longest word of a title', () => {
    const theme = new Theme();

    expect(ruleOf(theme, theme.longestWord('Menta y manteca'))).toBe('--longest:7');
  });

  it('gives the same rule one class, and tells apart rules that differ upright', () => {
    const theme = new Theme();

    expect(theme.ink(colour('#111111'))).toBe(theme.ink(colour('#111111')));
    expect(theme.ink(colour('#111111'), colour('#222222'))).not.toBe(theme.ink(colour('#111111')));
  });

  it('raises the quiet ink of a paper where 65% would not read, and says nothing where it would', () => {
    const theme = new Theme();
    const faint = theme.look({ paper: flatPaper(colour('#ffffff')), ink: colour('#595959') });
    const strong = theme.look(look('#ffffff'));

    expect(Number(/--quiet:([\d.]+)/.exec(ruleOf(theme, faint) ?? '')?.[1])).toBeGreaterThan(0.65);
    expect(ruleOf(theme, strong)).not.toContain('--quiet');
  });
});
