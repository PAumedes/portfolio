import { describe, expect, it } from 'vitest';
import { flatPaper, legibility, serialisePaper } from '../../src/domain/paper';
import { suggestPairs, withCurrent, type ColourPair } from '../../src/domain/suggest-pairs';
import { colour } from '../support/builders';

type Rgb = readonly [number, number, number];

const WIDTH = 120;
const HEIGHT = 180;

function picture(paint: (x: number, y: number) => Rgb) {
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) data.set([...paint(x, y), 255], (y * WIDTH + x) * 4);
  }
  return { width: WIDTH, height: HEIGHT, data };
}

/** A sitter before a backdrop: pink makeup, ice blue paint, gold cloth. */
const sitter = (backdrop: Rgb) =>
  picture((x, y) => {
    if (x < 25 || x >= 95 || y < 20) return backdrop;
    if (y < 70) return [218, 185, 206];
    if (y < 110) return [150, 215, 230];
    if (y < 140) return [190, 130, 40];
    return [60, 20, 40];
  });

const BLACK: Rgb = [2, 11, 12];
const PINK: Rgb = [240, 214, 228];

const distance = (a: string, b: string) =>
  Math.hypot(
    ...[1, 3, 5].map((at) => parseInt(a.slice(at, at + 2), 16) - parseInt(b.slice(at, at + 2), 16)),
  );
const paperOf = ({ paper }: ColourPair) => serialisePaper(paper);

describe('the colour pairs of the opening photos', () => {
  it.each([
    ['on black', [sitter(BLACK)]],
    ['on pink', [sitter(PINK)]],
    ['on both', [sitter(BLACK), sitter(PINK)]],
  ])('are five that can all be read, no two alike: %s', (_name, photos) => {
    const pairs = suggestPairs(photos);

    expect(pairs).toHaveLength(5);
    for (const [at, one] of pairs.entries()) {
      expect(legibility(one.ink, one.paper).warning).toBe(false);
      for (const other of pairs.slice(at + 1)) {
        const papers = distance(
          one.paper.stops[0]?.colour ?? '',
          other.paper.stops[0]?.colour ?? '',
        );
        expect(Math.max(papers, distance(one.ink, other.ink))).toBeGreaterThanOrEqual(48);
      }
    }
  });

  it('start with the backdrop, and take more than one paper from the photo', () => {
    const pairs = suggestPairs([sitter(BLACK)]);

    expect(pairs[0]?.paper.stops[0]?.colour).toBe('#020b0c');
    expect(new Set(pairs.map(paperOf)).size).toBeGreaterThan(1);
    // Several inks on the backdrop, as that is the paper that suits it best.
    const [first] = pairs;
    const onIt = pairs.filter((pair) => first && paperOf(pair) === paperOf(first));
    expect(onIt.length).toBeGreaterThan(1);
  });

  it('take the inks from the photo', () => {
    const [first] = suggestPairs([sitter(BLACK)]);

    // Not the plain white that any photo would be given.
    expect(first?.ink).not.toBe('#ffffff');
  });

  it('take both backdrops of two photos', () => {
    const papers = suggestPairs([sitter(BLACK), sitter(PINK)]).map(
      (pair) => pair.paper.stops[0]?.colour,
    );

    expect(papers).toContain('#020b0c');
    expect(papers).toContain('#f0d6e4');
  });

  it('are none without a photo', () => {
    expect(suggestPairs([])).toEqual([]);
  });

  it('are fewer where the photo gives no more', () => {
    const pairs = suggestPairs([picture(() => [255, 255, 255])]);

    expect(pairs.length).toBeGreaterThan(0);
    expect(pairs.length).toBeLessThan(5);
  });
});

describe('the current look among the pairs', () => {
  const pairs = suggestPairs([sitter(BLACK)]);
  const other = { paper: flatPaper(colour('#fde9fb')), ink: colour('#a3125f') };

  it('is marked where it is one of them', () => {
    const [, , third] = pairs;

    expect(third && withCurrent(pairs, third)).toEqual({ pairs, current: 2 });
  });

  it('comes first where it is none of them, and they stay five', () => {
    const found = withCurrent(pairs, other);

    expect(found.current).toBe(0);
    expect(found.pairs).toEqual([other, ...pairs.slice(0, 4)]);
  });

  it('is all there is without photos', () => {
    expect(withCurrent([], other)).toEqual({ pairs: [other], current: 0 });
  });
});
