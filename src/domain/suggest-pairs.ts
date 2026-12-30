/**
 * Ready pairs of paper and ink from the photos of a series, to be chosen from. The papers are the
 * backdrops of the opening photos, and light tints of the colours they are known for; the inks
 * are the vivid colours of the photos, each of its own hue.
 */
import { relativeLuminance, type Colour } from './colour';
import { flatPaper, legibility, middleColour, serialisePaper, type Paper } from './paper';
import { colourOf, distance, pixelsIn, rgbOf, type Pixels, type Rgb } from './pixels';
import { fromHsl, inksFor, madeReadable, toHsl } from './suggest-inks';
import { paperOfEdges } from './suggest-paper';

export interface ColourPair {
  readonly paper: Paper;
  readonly ink: Colour;
}

const MOST_PAIRS = 5;
/** Photos of no colour are still offered this many, where they can be. */
const LEAST_PAIRS = 3;
/** Papers without a colour, from light to middle, for those. */
const QUIET = [0.9, 0.62];
/** How many of the five are on a backdrop, where there are colours for the rest. */
const ON_BACKDROP = 3;
/** Colours closer than this look like one. */
const DISTINCT = 48;
/** The hues are gathered in this many parts of the turn. */
const HUES = 24;
/** Hues closer than this, in sixths of a turn, are one colour. */
const SAME_HUE = 0.5;
/** Skin stands apart from paint and cloth of nearly its hue. */
const SAME_AS_SKIN = 0.25;
/** Under these a pixel has no hue to speak of: too grey, or too dark to tell. */
const COLOURFUL = 0.12;
const LIT = 70;
/** A hue of fewer pixels than this share is a speck. */
const SPECK = 0.004;
/** The hues of skin and of its shadows, in sixths of a turn, and the chroma of paint or cloth. */
const SKIN_HUES = [5 / 60, 45 / 60] as const;
const SKIN_CHROMA = 0.5;
/** The gold a warm light is offered as: yellower and paler than skin, so it is no second pink. */
const GOLD = { hue: 33 / 60, saturation: 0.7, lightness: 0.84 };
/** How much an opening photo counts beside another. */
const OPENS = 3;
/** Every other pixel is read, each way: enough to tell the colours of a photo. */
const STEP = 2;
/** A paper darker than this takes light inks. */
const DARK = 0.18;
/** An ink of no colour: this little chroma, and lighter than near black. */
const GREY_CHROMA = 0.1;
const NEAR_BLACK = 60;

const chromaOf = ([r, g, b]: Rgb) => (Math.max(r, g, b) - Math.min(r, g, b)) / 255;

const isSkin = (colour: Rgb) => {
  const [hue] = toHsl(colour);
  return hue >= SKIN_HUES[0] && hue < SKIN_HUES[1] && chromaOf(colour) < SKIN_CHROMA;
};

const hueApart = (a: number, b: number) => Math.min(Math.abs(a - b), 6 - Math.abs(a - b));

/** A colour a photo is known for, and how much it says. */
interface Voice {
  readonly colour: Rgb;
  readonly hue: number;
  readonly skin: boolean;
  readonly weight: number;
}

interface Sum {
  r: number;
  g: number;
  b: number;
  /** The pixels, each counted by how vivid it is. */
  vivid: number;
  weight: number;
}

/** Adds the colourful pixels of a photo to those of its hues, a vivid one for more. */
function gather(sums: Map<number, Sum>, photo: Pixels, counts: number): void {
  const { width, height } = photo;
  const all = pixelsIn(photo, [0, 0, width, height]);
  const found = new Map<number, Rgb[]>();
  let read = 0;
  for (let at = 0; at < all.length; at += STEP) {
    if (Math.floor(at / width) % STEP !== 0) continue;
    read++;
    const colour = all[at] as Rgb;
    if (chromaOf(colour) < COLOURFUL || Math.max(...colour) < LIT) continue;
    const part = Math.floor((toHsl(colour)[0] * HUES) / 6) % HUES;
    const there = found.get(part) ?? [];
    there.push(colour);
    found.set(part, there);
  }
  for (const [part, colours] of found) {
    const share = colours.length / read;
    if (share < SPECK) continue;
    const sum = sums.get(part) ?? { r: 0, g: 0, b: 0, vivid: 0, weight: 0 };
    let vivid = 0;
    for (const colour of colours) {
      const much = chromaOf(colour) ** 3;
      sum.r += colour[0] * much;
      sum.g += colour[1] * much;
      sum.b += colour[2] * much;
      vivid += much;
    }
    sum.vivid += vivid;
    // Vivid before large: a little paint says more than a lot of a dull colour.
    sum.weight += counts * Math.sqrt(share) * (vivid / colours.length);
    sums.set(part, sum);
  }
}

/**
 * The colours of the photos, the ones that say most first, each of its own hue. Skin comes last:
 * on a dark paper it stands for the warm light of the photo.
 */
function voicesAmong(openings: readonly Pixels[], others: readonly Pixels[]): Voice[] {
  const sums = new Map<number, Sum>();
  for (const photo of openings) gather(sums, photo, OPENS);
  for (const photo of others) gather(sums, photo, 1);
  const all = [...sums.values()].map(({ r, g, b, vivid, weight }) => {
    const colour: Rgb = [r / vivid, g / vivid, b / vivid];
    const skin = isSkin(colour);
    return { colour, skin, hue: toHsl(colour)[0], weight: skin ? weight / 20 : weight };
  });
  const kept: Voice[] = [];
  for (const voice of all.toSorted((a, b) => b.weight - a.weight)) {
    const own = kept.every((other) => {
      const least = voice.skin === other.skin ? SAME_HUE : SAME_AS_SKIN;
      return hueApart(voice.hue, other.hue) >= least;
    });
    if (own) kept.push(voice);
  }
  return kept;
}

const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

const shade = (hue: number, saturation: number, lightness: number): Rgb => {
  const [r, g, b] = fromHsl(hue, saturation, lightness);
  return [Math.round(r), Math.round(g), Math.round(b)];
};

/** The voice as an ink on `paper`: light on a dark one, deep on a light one. */
function inkOf({ colour, skin }: Voice, paper: Paper): Colour | null {
  const [hue, saturation, lightness] = toHsl(colour);
  const dark = paper.stops.every((stop) => relativeLuminance(stop.colour) < DARK);
  if (skin && !dark) return null;
  // A light ink keeps its colour only if it has enough of it.
  const [rich, wanted] = dark
    ? [between(saturation * 1.4, 0.45, 0.75), between(lightness, 0.74, 0.82)]
    : [saturation, Math.min(lightness, 0.3)];
  const readable = (one: Rgb) => !legibility(colourOf(one), paper).warning;
  const own = skin
    ? shade(Math.max(hue, GOLD.hue), GOLD.saturation, GOLD.lightness)
    : shade(hue, rich, wanted);
  const ink = madeReadable(own, readable);
  // Made so light or deep that no hue is left of it, it is not that colour.
  return ink && chromaOf(ink) >= GREY_CHROMA ? colourOf(ink) : null;
}

/** A light paper of the hue of a voice, with a deep ink of the same. */
function tinted({ hue, colour }: Voice): ColourPair | null {
  const saturation = between(toHsl(colour)[1], 0.3, 0.55);
  const paper = flatPaper(colourOf(shade(hue, saturation, 0.76)));
  const ink = colourOf(shade(hue, saturation, 0.12));
  return legibility(ink, paper).warning ? null : { paper, ink };
}

/** Flat papers of hardly any colour, of the hue of the backdrop, each with a near black ink. */
function quietPairs([backdrop]: readonly Paper[]): ColourPair[] {
  if (!backdrop) return [];
  const [hue, saturation] = toHsl(rgbOf(middleColour(backdrop)));
  const little = Math.min(saturation, 0.12);
  return QUIET.map((lightness) => ({
    paper: flatPaper(colourOf(shade(hue, little, lightness))),
    ink: colourOf(shade(hue, little, 0.08)),
  }));
}

const middleOf = (paper: Paper) => rgbOf(middleColour(paper));

/** The backdrop of a photo: its gradient, or its one colour where no ink reads on that. */
function backdropOf(photo: Pixels): Paper {
  const { paper, flat } = paperOfEdges(photo);
  return inksFor(photo, paper).length > 0 ? paper : flat;
}

/** The backdrops of the photos, each clearly unlike those before it. */
function backdropsOf(photos: readonly Pixels[]): Paper[] {
  const kept: Paper[] = [];
  for (const paper of photos.map(backdropOf)) {
    if (kept.every((other) => distance(middleOf(paper), middleOf(other)) >= DISTINCT)) {
      kept.push(paper);
    }
  }
  return kept;
}

const differ = (a: ColourPair, b: ColourPair) =>
  distance(middleOf(a.paper), middleOf(b.paper)) >= DISTINCT ||
  distance(rgbOf(a.ink), rgbOf(b.ink)) >= DISTINCT;

const isColourless = (ink: Colour) => {
  const colour = rgbOf(ink);
  return chromaOf(colour) < GREY_CHROMA && Math.max(...colour) > NEAR_BLACK;
};

/** The first backdrop with each voice in turn, and each other backdrop with its best. */
function onBackdrops(backdrops: readonly Paper[], voices: readonly Voice[]): ColourPair[] {
  const pairsOf = (paper: Paper) =>
    voices.flatMap((voice) => {
      const ink = inkOf(voice, paper);
      return ink ? [{ paper, ink }] : [];
    });
  const [first, ...rest] = backdrops.map(pairsOf);
  const [best, ...more] = first ?? [];
  return [best, ...rest.map((pairs) => pairs[0]), ...more].filter((pair) => pair !== undefined);
}

/** One ink of no colour, on a backdrop, for where the colours do not fill the five. */
function plainPair(openings: readonly Pixels[], backdrops: readonly Paper[]): ColourPair[] {
  const [photo] = openings;
  const [paper] = backdrops;
  if (!photo || !paper) return [];
  const inks = inksFor(photo, paper);
  const ink = inks.find(isColourless) ?? inks.at(-1);
  return ink ? [{ paper, ink }] : [];
}

/** `openings` are the photos the series opens with, `others` more of it. */
export function suggestPairs(
  openings: readonly Pixels[],
  others: readonly Pixels[] = [],
): ColourPair[] {
  const backdrops = backdropsOf(openings);
  const voices = voicesAmong(openings, others);
  const chosen: ColourPair[] = [];
  const take = (from: readonly (ColourPair | null)[], upTo: number) => {
    for (const pair of from) {
      if (chosen.length >= upTo) return;
      if (pair && chosen.every((other) => differ(pair, other))) chosen.push(pair);
    }
  };
  const onIt = onBackdrops(backdrops, voices);
  const tints = voices.filter(({ skin }) => !skin).map(tinted);
  take(onIt, ON_BACKDROP);
  take(tints, MOST_PAIRS);
  take(onIt, MOST_PAIRS);
  if (!chosen.some(({ ink }) => isColourless(ink)))
    take(plainPair(openings, backdrops), MOST_PAIRS);
  take(quietPairs(backdrops), LEAST_PAIRS);
  return chosen;
}

const same = (a: ColourPair, b: ColourPair) =>
  a.ink === b.ink && serialisePaper(a.paper) === serialisePaper(b.paper);

/** The pairs to show: the current look among them, first where it is none of them. */
export function withCurrent(
  pairs: readonly ColourPair[],
  look: ColourPair,
): { readonly pairs: readonly ColourPair[]; readonly current: number } {
  const at = pairs.findIndex((pair) => same(pair, look));
  if (at >= 0) return { pairs, current: at };
  const current = { paper: look.paper, ink: look.ink };
  return { pairs: [current, ...pairs].slice(0, MOST_PAIRS), current: 0 };
}
