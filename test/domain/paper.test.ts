import { describe, expect, it } from 'vitest';
import { parseColour } from '../../src/domain/colour';
import {
  createPaper,
  flatPaper,
  isGraded,
  isLight,
  legibility,
  paperToCss,
  parsePaper,
  serialisePaper,
  shownContrast,
} from '../../src/domain/paper';
import { errorOf, valueOf } from '../support/result';

const colour = (hex: string) => valueOf(parseColour(hex));
const stop = (hex: string, position: number) => ({ colour: colour(hex), position });
const mintButter = () =>
  valueOf(createPaper('horizontal', [stop('#b0c8a6', 50), stop('#ead9b1', 50)]));

describe('paper', () => {
  it('renders a flat paper as its colour', () => {
    expect(paperToCss(flatPaper(colour('#FDE9FB')))).toBe('#fde9fb');
  });

  it('renders a vertical backdrop as a top-to-bottom gradient', () => {
    const paper = valueOf(
      createPaper('vertical', [stop('#b2aba5', 0), stop('#c0b9b3', 45.5), stop('#a29b95', 100)]),
    );

    expect(paperToCss(paper)).toBe(
      'linear-gradient(180deg, #b2aba5 0%, #c0b9b3 45.5%, #a29b95 100%)',
    );
  });

  it('renders two stops at one position as a hard split', () => {
    expect(paperToCss(mintButter())).toBe('linear-gradient(90deg, #b0c8a6 50%, #ead9b1 50%)');
  });

  it('cannot be changed through the array it was made from', () => {
    const stops = [stop('#000000', 0)];
    const paper = valueOf(createPaper('vertical', stops));

    stops.push(stop('#ffffff', 100));

    expect(paper.stops).toHaveLength(1);
  });

  it('takes up to 16 stops', () => {
    const stops = (count: number) => Array.from({ length: count }, () => stop('#000000', 0));

    expect(createPaper('vertical', stops(16)).ok).toBe(true);
    expect(errorOf(createPaper('vertical', stops(17)))).toContain('16');
  });

  it.each([
    ['no stops', []],
    ['a position below 0', [stop('#000000', -1)]],
    ['a position above 100', [stop('#000000', 101)]],
    ['a position that is not a number', [stop('#000000', Number.NaN)]],
    ['descending positions', [stop('#000000', 60), stop('#ffffff', 40)]],
  ])('rejects %s', (_, stops) => {
    expect(createPaper('vertical', stops).ok).toBe(false);
  });
});

describe('paper as JSON', () => {
  it('survives a round trip', () => {
    expect(valueOf(parsePaper(serialisePaper(mintButter())))).toEqual(mintButter());
  });

  it('normalises colours on the way in', () => {
    const json = '{"direction":"vertical","stops":[{"colour":"#FFFFFF","position":0}]}';

    expect(valueOf(parsePaper(json))).toEqual(flatPaperAt('vertical', '#ffffff'));
  });

  it.each([
    ['text that is not JSON', 'linear-gradient(red, blue)'],
    ['a JSON value that is not an object', '42'],
    ['null', 'null'],
    [
      'an unknown direction',
      '{"direction":"diagonal","stops":[{"colour":"#ffffff","position":0}]}',
    ],
    ['missing stops', '{"direction":"vertical"}'],
    ['a stop that is not an object', '{"direction":"vertical","stops":[null]}'],
    ['raw CSS as a colour', '{"direction":"vertical","stops":[{"colour":"red","position":0}]}'],
    ['a text position', '{"direction":"vertical","stops":[{"colour":"#ffffff","position":"0"}]}'],
    ['invalid stops', '{"direction":"vertical","stops":[]}'],
  ])('rejects %s', (_, json) => {
    expect(errorOf(parsePaper(json))).not.toBe('');
  });
});

describe('legibility', () => {
  it('reports the worst contrast of the ink across every stop', () => {
    const paper = valueOf(createPaper('vertical', [stop('#ffffff', 0), stop('#767676', 100)]));

    const report = legibility(colour('#000000'), paper);

    expect(report.worstContrast).toBeCloseTo(4.62, 2);
    expect(report.warning).toBe(false);
  });

  it.each([
    ['#9a6c5a', 4.4999999, true],
    ['#7c7290', 4.5000006, false],
  ])('puts the line at 4.5:1: %s on white is %d', (ink, contrast, warning) => {
    const report = legibility(colour(ink), flatPaper(colour('#ffffff')));

    expect(report.worstContrast).toBeCloseTo(contrast, 7);
    expect(report.warning).toBe(warning);
  });

  it('finds the ink vanishing part way along a gradient', () => {
    const paper = valueOf(createPaper('vertical', [stop('#000000', 0), stop('#ffffff', 100)]));

    expect(legibility(colour('#777777'), paper)).toEqual({ worstContrast: 1, warning: true });
  });

  it('does not blend across a hard split', () => {
    const paper = valueOf(createPaper('horizontal', [stop('#000000', 50), stop('#ffffff', 50)]));

    expect(legibility(colour('#767676'), paper).worstContrast).toBeGreaterThan(4.5);
  });

  it('warns below 4.5:1', () => {
    const report = legibility(colour('#777777'), flatPaper(colour('#ffffff')));

    expect(report.worstContrast).toBeLessThan(4.5);
    expect(report.warning).toBe(true);
  });
});

function flatPaperAt(direction: 'horizontal' | 'vertical', hex: string) {
  return valueOf(createPaper(direction, [stop(hex, 0)]));
}

describe('isLight', () => {
  const paper = (...colours: string[]) =>
    valueOf(
      createPaper(
        'vertical',
        colours.map((hex, i) => ({ colour: colour(hex), position: i })),
      ),
    );

  it('is true when dark ink reads better than light ink over the whole paper', () => {
    expect(isLight(paper('#fde9fb'))).toBe(true);
    expect(isLight(paper('#a09993', '#e6e5e3'))).toBe(true);
  });

  it('is false when any part of the paper is dark', () => {
    expect(isLight(paper('#7d2f31'))).toBe(false);
    expect(isLight(paper('#fde9fb', '#023867'))).toBe(false);
  });
});

describe('isGraded', () => {
  const stops = [stop('#ffffff', 0), stop('#000000', 100)];

  it('is true for a paper that changes from top to bottom', () => {
    expect(isGraded(valueOf(createPaper('vertical', stops)))).toBe(true);
  });

  it('is false for a flat paper and for one that changes across', () => {
    expect(isGraded(flatPaper(colour('#ffffff')))).toBe(false);
    expect(isGraded(valueOf(createPaper('horizontal', stops)))).toBe(false);
  });
});

describe('a contrast as it is shown', () => {
  it.each([
    [4.499, '4.4'],
    [4.5, '4.5'],
    [21, '21.0'],
  ])('rounds %d down, to %s', (ratio, shown) => {
    expect(shownContrast(ratio)).toBe(shown);
  });
});
