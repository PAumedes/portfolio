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

/** Strips of colours over a backdrop, each with the share of the width given. */
const painted = (backdrop: Rgb, strips: readonly (readonly [Rgb, number])[]) =>
  picture((x, y) => {
    if (x < 20 || x >= 100 || y < 20) return backdrop;
    let edge = 20;
    for (const [colour, width] of strips) {
      edge += width;
      if (x < edge) return colour;
    }
    return backdrop;
  });

const SKIN: Rgb = [190, 140, 115];
const SHADOW: Rgb = [95, 60, 45];
const SILVER: Rgb = [200, 204, 208];
const BLUE: Rgb = [40, 110, 230];
const PINK_PAINT: Rgb = [235, 70, 170];
const GOLD: Rgb = [235, 175, 50];

const channels = (hex: string): Rgb =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as unknown as Rgb;
const chroma = (hex: string) => {
  const rgb = channels(hex);
  return (Math.max(...rgb) - Math.min(...rgb)) / 255;
};
/** In degrees. */
const hue = (hex: string) => {
  const [r, g, b] = channels(hex);
  const angle = (Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180) / Math.PI;
  return (angle + 360) % 360;
};
const apartInHue = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
const hasHue = (colours: readonly string[], of: Rgb) => {
  const wanted = hue(`#${of.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`);
  return colours.some((colour) => chroma(colour) >= 0.1 && apartInHue(hue(colour), wanted) <= 20);
};
/** A grey or a white: an ink or a paper with no colour of its own, near black apart. */
const isColourless = (hex: string) => chroma(hex) < 0.1 && Math.max(...channels(hex)) > 60;
const inksOf = (pairs: readonly ColourPair[]) => pairs.map(({ ink }) => ink);
const papersOf = (pairs: readonly ColourPair[]) =>
  pairs.map(({ paper }) => paper.stops[0]?.colour ?? '');

describe('the colours of the pairs', () => {
  // Mostly skin and silver, with a little vivid paint.
  const painted1 = painted(BLACK, [
    [SKIN, 34],
    [SHADOW, 14],
    [SILVER, 22],
    [BLUE, 5],
    [PINK_PAINT, 5],
  ]);

  it('are the vivid ones of the photo, however little there is of them', () => {
    const inks = inksOf(suggestPairs([painted1]));

    expect(hasHue(inks, BLUE)).toBe(true);
    expect(hasHue(inks, PINK_PAINT)).toBe(true);
  });

  it('differ in hue from one ink to the next on the backdrop', () => {
    const [first, second] = suggestPairs([painted1]);

    expect(apartInHue(hue(first?.ink ?? ''), hue(second?.ink ?? ''))).toBeGreaterThanOrEqual(30);
  });

  it('have at most one grey or white ink', () => {
    const grey = painted(BLACK, [
      [SILVER, 50],
      [PINK_PAINT, 6],
    ]);

    expect(inksOf(suggestPairs([grey])).filter(isColourless).length).toBeLessThanOrEqual(1);
  });

  it('give a coloured paper from a colour the photo is known for, not its skin', () => {
    const [backdrop, ...papers] = [...new Set(papersOf(suggestPairs([painted1])))];

    expect(backdrop).toBe('#020b0c');
    expect(papers.length).toBeGreaterThan(0);
    expect(hasHue(papers, BLUE) || hasHue(papers, PINK_PAINT)).toBe(true);
    expect(hasHue(papers, SKIN)).toBe(false);
  });

  it('turn a warm light into a gold that is no second pink', () => {
    const lights = painted(BLACK, [
      [[219, 130, 145], 12],
      [[150, 200, 225], 10],
      [[185, 150, 135], 34],
    ]);

    const inks = inksOf(suggestPairs([lights]));

    const gold = inks.find((ink) => hue(ink) >= 28 && hue(ink) <= 45);
    expect(gold).toBeDefined();
    expect(inks.some((ink) => hue(ink) >= 340)).toBe(true);
  });

  it.each([
    ['dark', [2, 11, 12] as const],
    ['light', [235, 235, 235] as const],
  ])('still give a choice where the %s photo has no colour', (_name, backdrop) => {
    const pairs = suggestPairs([painted(backdrop, [[[60, 60, 60], 30]])]);

    expect(pairs.length).toBeGreaterThanOrEqual(3);
    expect(inksOf(pairs).filter(isColourless).length).toBeLessThanOrEqual(1);
    for (const pair of pairs) expect(legibility(pair.ink, pair.paper).warning).toBe(false);
  });

  it('take those of the other photos of the series too, on the paper of the opening', () => {
    const plain = painted(BLACK, [[SILVER, 40]]);
    const others = [painted(PINK, [[GOLD, 20]])];

    const pairs = suggestPairs([plain], others);

    expect(hasHue(inksOf(pairs), GOLD)).toBe(true);
    // The paper of a photo that does not open the series is not offered.
    expect(papersOf(pairs)).not.toContain('#f0d6e4');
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
