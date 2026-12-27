/** Inks from the colours inside a photo, made dark or light enough to be read on a paper. */
import { relativeLuminance, type Colour } from './colour';
import { legibility, type Paper } from './paper';
import { colourOf, distance, pixelsIn, type Pixels, type Rgb } from './pixels';

/** Near black, then white, then black: the first that can be read is offered with the rest. */
const PLAIN_INKS: readonly Rgb[] = [
  [20, 17, 15],
  [255, 255, 255],
  [0, 0, 0],
];
const COLOURED_INKS = 5;
/** Inks closer than this look like one. */
const DISTINCT = 48;
/** Under this luminance a paper is as good as black, and its inks are light ones. */
const BLACK_PAPER = 0.03;
/** What an ink reads at on black, which near the bare minimum would be a dim one. */
const LIGHT_INK = 11;
/** A colour of fewer pixels than this share is a speck. */
const SPECK = 0.002;

/** The colours of the inside of a photo, with how much of it each takes. */
function coloursInside(pixels: Pixels): { colour: Rgb; share: number }[] {
  const { width, height } = pixels;
  const inside = pixelsIn(pixels, [
    Math.floor(width * 0.08),
    Math.floor(height * 0.05),
    Math.ceil(width * 0.92),
    Math.ceil(height * 0.95),
  ]);
  const groups = new Map<number, { sum: [number, number, number]; count: number }>();
  for (const [r, g, b] of inside) {
    // Sixteen steps of each channel.
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const group = groups.get(key) ?? { sum: [0, 0, 0], count: 0 };
    group.sum = [group.sum[0] + r, group.sum[1] + g, group.sum[2] + b];
    group.count++;
    groups.set(key, group);
  }
  return [...groups.values()].map(({ sum: [r, g, b], count }) => ({
    colour: [r / count, g / count, b / count],
    share: count / inside.length,
  }));
}

const chroma = ([r, g, b]: Rgb) => (Math.max(r, g, b) - Math.min(r, g, b)) / 255;

/** Saturated, or very dark, or very light: a colour that says something. */
const speaks = (colour: Rgb) =>
  chroma(colour) >= 0.25 || Math.max(...colour) < 60 || Math.min(...colour) > 200;

export function inksFor(pixels: Pixels, paper: Paper): Colour[] {
  const black = paper.stops.every(({ colour }) => relativeLuminance(colour) < BLACK_PAPER);
  const readable = (colour: Rgb) => {
    const { worstContrast, warning } = legibility(colourOf(colour), paper);
    return black ? worstContrast >= LIGHT_INK : !warning;
  };
  const plain = PLAIN_INKS.find(readable);
  const candidates = coloursInside(pixels)
    .filter(({ colour, share }) => share >= SPECK && speaks(colour))
    // Vivid before large: a little red of the lips says more than a lot of brown.
    .toSorted(
      (a, b) =>
        Math.sqrt(b.share) * (0.15 + chroma(b.colour)) -
        Math.sqrt(a.share) * (0.15 + chroma(a.colour)),
    );

  const inks: Rgb[] = [];
  for (const { colour } of candidates) {
    if (inks.length === COLOURED_INKS) break;
    const ink = madeReadable(colour, readable);
    const others = plain ? [...inks, plain] : inks;
    if (ink && others.every((other) => distance(ink, other) >= DISTINCT)) inks.push(ink);
  }
  return [...inks, ...(plain ? [plain] : [])].map(colourOf);
}

/** The colour, only as much darker or lighter as it takes to be read; null if it never can. */
function madeReadable(colour: Rgb, readable: (colour: Rgb) => boolean): Rgb | null {
  const [hue, saturation, lightness] = toHsl(colour);
  if (readable(colour)) return colour;
  for (let step = 0.01; step <= 1; step += 0.01) {
    for (const moved of [lightness - step, lightness + step]) {
      if (moved < 0 || moved > 1) continue;
      // Rounded as it will be written, so that what is checked is what is offered.
      const [r, g, b] = fromHsl(hue, saturation, moved);
      const shade: Rgb = [Math.round(r), Math.round(g), Math.round(b)];
      if (readable(shade)) return shade;
    }
  }
  return null;
}

/** Hue in sixths of a turn; saturation and lightness from 0 to 1. */
function toHsl([r, g, b]: Rgb): [number, number, number] {
  const [red, green, blue] = [r / 255, g / 255, b / 255];
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  const span = max - min;
  if (span === 0) return [0, 0, lightness];
  const saturation = span / (1 - Math.abs(2 * lightness - 1));
  let hue = (red - green) / span + 4;
  if (max === red) hue = ((green - blue) / span + 6) % 6;
  else if (max === green) hue = (blue - red) / span + 2;
  return [hue, saturation, lightness];
}

function fromHsl(hue: number, saturation: number, lightness: number): Rgb {
  const amount = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset: number) => {
    const place = (offset + hue * 2) % 12;
    return 255 * (lightness - amount * Math.max(-1, Math.min(place - 3, 9 - place, 1)));
  };
  return [channel(0), channel(8), channel(4)];
}
