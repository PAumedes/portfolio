import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../../src/domain/colour';
import { createPaper, flatPaper } from '../../src/domain/paper';
import { QUIET, quietOpacity } from '../../src/domain/quiet-ink';
import { colour } from '../support/builders';
import { valueOf } from '../support/result';

/** The colour seen where `ink` lies on `paper` at this opacity, as a browser mixes them. */
function seen(ink: string, paper: string, opacity: number) {
  const channel = (at: number) => {
    const [over, under] = [ink, paper].map((hex) => parseInt(hex.slice(at, at + 2), 16));
    const mixed = Math.round((over ?? 0) * opacity + (under ?? 0) * (1 - opacity));
    return mixed.toString(16).padStart(2, '0');
  };
  return colour(`#${channel(1)}${channel(3)}${channel(5)}`);
}

const contrast = (ink: string, paper: string, opacity: number) =>
  contrastRatio(seen(ink, paper, opacity), colour(paper));

describe('quietOpacity', () => {
  it('is 65% where the ink still reads at that', () => {
    expect(QUIET).toBe(0.65);
    expect(quietOpacity(colour('#14110f'), flatPaper(colour('#ffffff')))).toBe(0.65);
  });

  it.each([
    ['#a3125f', '#fde9fb'],
    ['#595959', '#ffffff'],
    ['#fbe6bd', '#6b2412'],
  ])('is raised for %s on %s until it reads, and no further', (ink, paper) => {
    const opacity = quietOpacity(colour(ink), flatPaper(colour(paper)));

    expect(contrast(ink, paper, opacity)).toBeGreaterThanOrEqual(4.5);
    if (opacity > 0.65) expect(contrast(ink, paper, opacity - 0.01)).toBeLessThan(4.5);
  });

  it('is full for an ink that does not read as it is', () => {
    expect(quietOpacity(colour('#999999'), flatPaper(colour('#ffffff')))).toBe(1);
  });

  it('reads on every colour of a paper with several', () => {
    const paper = valueOf(
      createPaper('vertical', [
        { colour: colour('#ffffff'), position: 0 },
        { colour: colour('#c9c9c9'), position: 100 },
      ]),
    );
    const opacity = quietOpacity(colour('#222222'), paper);

    expect(opacity).toBeGreaterThan(0.65);
    expect(contrast('#222222', '#c9c9c9', opacity)).toBeGreaterThanOrEqual(4.5);
  });
});
