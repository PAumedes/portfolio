import { describe, expect, it } from 'vitest';
import { contrastRatio, relativeLuminance, type Colour } from '../../src/domain/colour';
import { legibility } from '../../src/domain/paper';
import { lookToTake, suggestLook, type Pixels } from '../../src/domain/suggest-look';

type Rgb = readonly [number, number, number];

const WIDTH = 120;
const HEIGHT = 180;

/** A generated photo, a pixel at a time. */
function picture(paint: (x: number, y: number) => Rgb): Pixels {
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) data.set([...paint(x, y), 255], (y * WIDTH + x) * 4);
  }
  return { width: WIDTH, height: HEIGHT, data };
}

/** The same grain on every run. */
const grain = (x: number, y: number) => ((x * 7 + y * 13) % 9) - 4;
const shaken = ([r, g, b]: Rgb, by: number): Rgb => [r + by, g + by, b + by];

const inside = (x: number, y: number, [left, top, right, bottom]: readonly number[]) =>
  x >= (left ?? 0) && x < (right ?? 0) && y >= (top ?? 0) && y < (bottom ?? 0);

/** A figure in the middle of a backdrop: dark hair, skin, red lips, a teal dress. */
function sitter(backdrop: (x: number, y: number) => Rgb) {
  return (x: number, y: number): Rgb => {
    if (inside(x, y, [50, 80, 70, 90])) return [190, 20, 60];
    if (inside(x, y, [40, 40, 80, 110])) return [215, 165, 140];
    if (inside(x, y, [35, 25, 85, 55])) return [45, 25, 30];
    if (inside(x, y, [30, 110, 90, 180])) return [15, 120, 125];
    return backdrop(x, y);
  };
}

const channels = (colour: Colour): Rgb => [
  parseInt(colour.slice(1, 3), 16),
  parseInt(colour.slice(3, 5), 16),
  parseInt(colour.slice(5, 7), 16),
];
const apart = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const near = (colour: Colour | undefined, to: Rgb, within = 8) =>
  colour !== undefined && apart(channels(colour), to) <= within;

/** Every ink there is can be read, and no two look alike. */
function expectGoodInks({ paper, inks }: ReturnType<typeof suggestLook>) {
  expect(inks.length).toBeGreaterThan(0);
  expect(inks.length).toBeLessThanOrEqual(6);
  for (const ink of inks) expect(legibility(ink, paper).warning, ink).toBe(false);
  for (const [at, ink] of inks.entries()) {
    for (const other of inks.slice(at + 1)) {
      expect(apart(channels(ink), channels(other)), `${ink} ${other}`).toBeGreaterThan(30);
    }
  }
}

const PINK: Rgb = [244, 217, 232];

/** Black at the top to white at the bottom. */
const fade = picture((_x, y) => {
  const light = Math.round((y * 255) / (HEIGHT - 1));
  return [light, light, light];
});

describe('the look that is saved without being looked at', () => {
  it('is flat where no colour can be read on the gradient, with an ink that reads', () => {
    const { paper, ink } = lookToTake(fade);

    expect(paper.stops).toHaveLength(1);
    expect(legibility(ink, paper).warning).toBe(false);
  });

  it('keeps a gradient that can be written on, and takes its first ink', () => {
    const pale = picture((_x, y) => shaken([250, 250, 250], -Math.round((y * 60) / HEIGHT)));

    const { paper, ink } = lookToTake(pale);

    expect(paper.stops.length).toBeGreaterThan(1);
    expect(ink).toBe(suggestLook(pale).inks[0]);
  });
});

describe('the paper suggested', () => {
  it('is flat where the edges agree, grain and all', () => {
    const found = suggestLook(picture(sitter((x, y) => shaken(PINK, grain(x, y)))));

    expect(found.busy).toBe(false);
    expect(found.paper.stops).toHaveLength(1);
    expect(near(found.paper.stops[0]?.colour, PINK)).toBe(true);
  });

  it('is a vertical gradient of up to four colours where the backdrop is graded', () => {
    const shade = (y: number): Rgb => {
      const at = y / (HEIGHT - 1);
      return [Math.round(200 - 190 * at), Math.round(220 - 160 * at), Math.round(235 - 105 * at)];
    };

    const { paper, busy } = suggestLook(picture(sitter((x, y) => shaken(shade(y), grain(x, y)))));

    expect(busy).toBe(false);
    expect(paper.direction).toBe('vertical');
    expect(paper.stops.length).toBeGreaterThan(1);
    expect(paper.stops.length).toBeLessThanOrEqual(4);
    expect(near(paper.stops[0]?.colour, shade(0), 14)).toBe(true);
    expect(near(paper.stops.at(-1)?.colour, shade(HEIGHT - 1), 14)).toBe(true);
    expect([paper.stops[0]?.position, paper.stops.at(-1)?.position]).toEqual([0, 100]);
  });

  it('leaves out hair and an arm that reach an edge', () => {
    const backdrop = sitter(() => PINK);
    const photo = picture((x, y) => {
      if (inside(x, y, [0, 20, 20, 90])) return [45, 25, 30];
      if (inside(x, y, [105, 120, WIDTH, 160])) return [215, 165, 140];
      return backdrop(x, y);
    });

    const { paper, busy } = suggestLook(photo);

    expect(busy).toBe(false);
    expect(paper.stops).toHaveLength(1);
    expect(near(paper.stops[0]?.colour, PINK)).toBe(true);
  });

  it('leaves out shoulders that reach both edges at the bottom', () => {
    const backdrop = sitter(() => PINK);
    const skin: Rgb = [170, 115, 100];
    const photo = picture((x, y) =>
      y >= 140 && (x < 20 || x >= WIDTH - 20) ? skin : backdrop(x, y),
    );

    const { paper, busy } = suggestLook(photo);

    expect(busy).toBe(false);
    expect(paper.stops).toHaveLength(1);
    expect(near(paper.stops[0]?.colour, PINK)).toBe(true);
  });

  it('is halfway between the sides of a backdrop lit from one of them', () => {
    const photo = picture(sitter((x) => (x < WIDTH / 2 ? [140, 134, 128] : [190, 184, 178])));

    const { paper, busy } = suggestLook(photo);

    expect(busy).toBe(false);
    expect(paper.stops).toHaveLength(1);
    expect(near(paper.stops[0]?.colour, [165, 159, 153])).toBe(true);
  });

  it('leaves a dark thing at one edge out of a backdrop lit from the side', () => {
    const lit = sitter((x) => (x < WIDTH / 2 ? [228, 227, 225] : [202, 196, 190]));
    const photo = picture((x, y) => (y >= 150 && x >= WIDTH - 20 ? [30, 30, 30] : lit(x, y)));

    const { paper } = suggestLook(photo);

    expect(paper.stops).toHaveLength(1);
    expect(near(paper.stops[0]?.colour, [215, 212, 208], 10)).toBe(true);
  });

  it('follows a sky that brightens fast behind streaks that differ side to side', () => {
    const [above, below]: Rgb[] = [
      [5, 80, 112],
      [85, 135, 152],
    ];
    const sky = (x: number, y: number): Rgb => {
      if (y < 90) return above ?? PINK;
      if (y >= 120) return below ?? PINK;
      return x < WIDTH / 2 ? [20, 40, 60] : [190, 200, 210];
    };

    const { paper } = suggestLook(picture(sky));

    expect(near(paper.stops[0]?.colour, [5, 80, 112])).toBe(true);
    expect(near(paper.stops.at(-1)?.colour, [85, 135, 152])).toBe(true);
  });

  it('is said to be doubtful where the edges are busy', () => {
    const scenery: Rgb[] = [
      [20, 90, 40],
      [230, 230, 200],
      [90, 60, 40],
      [40, 40, 120],
      [200, 40, 40],
    ];
    const block = (x: number, y: number) => Math.floor(x / 3) * 7 + Math.floor(y / 3) * 3;
    const photo = picture((x, y) => scenery[block(x, y) % scenery.length] ?? PINK);

    const found = suggestLook(photo);

    expect(found.busy).toBe(true);
    // What Framed stands its photos beside, and so something an ink can be read on.
    expect(found.paper.stops).toHaveLength(1);
    expect(found.inks.length).toBeGreaterThan(0);
  });
});

describe('the inks suggested', () => {
  it('come from the colours of the photo, moved until they can be read', () => {
    const found = suggestLook(picture(sitter(() => PINK)));
    const hues = found.inks.map(channels);

    expectGoodInks(found);
    expect(found.inks.length).toBeGreaterThanOrEqual(3);
    // The teal of the dress and the red of the lips, darkened where they had to be.
    expect(hues.some(([r, g, b]) => g > r + 40 && b > r + 40)).toBe(true);
    expect(hues.some(([r, g, b]) => r > g + 60 && r > b + 40)).toBe(true);
    expect(found.inks).toContain('#14110f');
  });

  it('keeps a colour that can be read as it is', () => {
    const found = suggestLook(picture(sitter(() => PINK)));

    // The red of the lips is dark enough for this pink already.
    expect(found.inks.some((ink) => near(ink, [190, 20, 60]))).toBe(true);
  });

  it('offers little beyond black for a photo of one colour', () => {
    const found = suggestLook(picture(() => [190, 190, 190]));

    expectGoodInks(found);
    expect(found.inks).toEqual(['#14110f']);
  });

  it('offers white and light inks on a very dark backdrop', () => {
    const found = suggestLook(picture(sitter(() => [8, 10, 24])));

    expectGoodInks(found);
    expect(found.inks).toContain('#ffffff');
    for (const ink of found.inks) {
      expect(relativeLuminance(ink)).toBeGreaterThan(0.15);
      expect(contrastRatio(ink, '#080a18' as Colour)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('can be read on a mid grey, where near black no longer can', () => {
    expectGoodInks(suggestLook(picture(() => [117, 117, 117])));
  });

  it('are none where no colour can be read all the way down', () => {
    expect(suggestLook(fade).inks).toEqual([]);
  });
});

describe('a photo on a black backdrop', () => {
  const NIGHT: Rgb = [2, 8, 10];
  const SKIN: Rgb = [178, 132, 112];
  const ICE: Rgb = [150, 196, 210];
  /** The light on skin and hair falls away to the backdrop: each row a little brighter. */
  const lit = (from: Rgb, to: Rgb, part: number): Rgb => [
    from[0] + (to[0] - from[0]) * part,
    from[1] + (to[1] - from[1]) * part,
    from[2] + (to[2] - from[2]) * part,
  ];
  const backdrop = (x: number, y: number) => shaken(NIGHT, Math.abs(grain(x, y)) / 2);
  const head = (x: number, y: number): Rgb | null => {
    if (inside(x, y, [40, 20, 85, 55])) return ICE;
    if (inside(x, y, [45, 55, 75, 115])) return SKIN;
    if (inside(x, y, [55, 92, 68, 98])) return [176, 74, 96];
    return null;
  };

  /** Shoulders that fill the width under the head, coming out of the dark. */
  const shoulders = picture((x, y) => {
    if (y >= 120) return lit(NIGHT, SKIN, Math.min(1, (y - 120) / 30));
    return head(x, y) ?? backdrop(x, y);
  });
  /** Hair down one side and a shoulder to the other edge. */
  const hair = picture((x, y) => {
    if (y >= 60 && x < 30) return [62, 36, 26];
    if (y >= 135 && x >= 60) return SKIN;
    return head(x, y) ?? backdrop(x, y);
  });

  it.each([
    ['shoulders', shoulders],
    ['hair and a shoulder', hair],
  ])('takes a near black paper, not brown, under %s', (_what, photo) => {
    const { paper, busy } = suggestLook(photo);

    expect(busy).toBe(false);
    for (const { colour } of paper.stops) expect(near(colour, NIGHT, 12), colour).toBe(true);
  });

  it('offers first a light ink with a colour of the photo', () => {
    const found = suggestLook(shoulders);
    const [first] = found.inks;

    expectGoodInks(found);
    expect(relativeLuminance(first as Colour)).toBeGreaterThan(0.45);
    const [r, g, b] = channels(first as Colour);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeGreaterThan(30);
  });
});

describe('the inks on a black paper', () => {
  it('are not made up from the black itself', () => {
    const { inks } = suggestLook(picture(() => [2, 8, 10]));

    expect(inks).toEqual(['#ffffff']);
  });
});

describe('the lights of a photo on black', () => {
  const NIGHT: Rgb = [2, 8, 10];
  /** Skin over much of it, and specks of pale glitter too many shades to count one by one. */
  const glitter = picture((x, y) => {
    if (inside(x, y, [40, 20, 80, 45])) {
      const shade = (x * 5 + y * 3) % 40;
      return [130 + shade, 170 + shade, 190 + shade];
    }
    return inside(x, y, [30, 50, 90, 180]) ? [178, 140, 128] : NIGHT;
  });

  it('come before its skin, however the shades of them are spread', () => {
    const [first] = suggestLook(glitter).inks;
    const [r, , b] = channels(first as Colour);

    expect(b).toBeGreaterThan(r + 20);
  });

  it('are those of its skin where there is nothing else', () => {
    const photo = picture((x, y) => (inside(x, y, [30, 50, 90, 180]) ? [178, 140, 128] : NIGHT));
    const [first] = suggestLook(photo).inks;
    const [r, , b] = channels(first as Colour);

    expect(r).toBeGreaterThan(b + 20);
    expect(relativeLuminance(first as Colour)).toBeGreaterThan(0.45);
  });
});

describe('a backdrop that is black in places only', () => {
  const WHITE: Rgb = [238, 238, 236];
  const BLACK: Rgb = [6, 6, 8];

  it.each([
    ['a black floor', (_x: number, y: number) => y >= 75],
    ['a black dress reaching both sides', (x: number, y: number) => y >= 60 && (x < 40 || x >= 80)],
  ])('is not a black paper for %s under a white one', (_what, isBlack) => {
    const { paper, busy } = suggestLook(
      picture((x, y) => shaken(isBlack(x, y) ? BLACK : WHITE, Math.abs(grain(x, y)) / 2)),
    );

    expect(busy).toBe(false);

    for (const { colour } of paper.stops) expect(near(colour, WHITE, 16), colour).toBe(true);
  });

  it('keeps its grey where black is the smaller part of it', () => {
    const grey: Rgb = [130, 130, 130];

    const { paper } = suggestLook(picture((_x, y) => (y < 60 ? BLACK : grey)));

    expect(paper.stops.some(({ colour }) => near(colour, grey, 16))).toBe(true);
  });

  it('keeps the gradient of a dark backdrop with nothing lit at its edges', () => {
    const shade = (y: number): Rgb => {
      const light = y < 110 ? 8 : 8 + Math.round(((y - 110) * 30) / (HEIGHT - 111));
      return [light, light, light];
    };

    const { paper } = suggestLook(picture((_x, y) => shade(y)));

    expect(paper.stops.length).toBeGreaterThan(1);
  });
});
