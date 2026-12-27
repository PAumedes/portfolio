/** The paper of a photo, read at its left and right edges, where the backdrop is. */
import { colourOf, distance, median, pixelsIn, type Pixels, type Rgb } from './pixels';
import { createPaper, flatPaper, type Paper, type Stop } from './paper';

/** How much of the width each edge takes. */
const EDGE = 0.04;
/** The edges are read in this many pieces from top to bottom. */
const BANDS = 24;
/** Colours this close are of one backdrop: grain and fall of light stay within it. */
const ALIKE = 28;
/** A piece of an edge is backdrop when this share of it is alike. */
const UNIFORM = 0.75;
/** Below these shares of pieces that are backdrop, and that agree side to side, it is busy. */
const ENOUGH_UNIFORM = 0.6;
const ENOUGH_AGREED = 0.25;
/** A backdrop whose pieces stay this close to one colour is flat. */
const FLAT = 12;
/** A gradient takes another stop while it is further than this from a piece. */
const FITS = 6;
const STOPS = 4;
/** Sides further apart than this are not one backdrop with the light on one of them. */
const LIT = 90;
/** A side is all backdrop when this share of its bands is. */
const WHOLE = 0.8;
/** A backdrop changes gently: a step larger than this from one band to the next is something else. */
const JUMP = 40;
/** What a gradient may change for each band hidden between two that are seen. */
const DRIFT = 20;
/** A colour with no channel above this is as good as black. */
const BLACK = 32;
/** With this share of the pieces of the edges black, the backdrop is black. */
const MOSTLY = 0.5;
/** The top of a black backdrop is black too: a black floor or dress leaves it light. */
const TOP = BANDS / 4;
/** Further than this from a black backdrop, a colour at its edge is of what stands before it. */
const NOT_ITS_SHADE = 60;

interface Piece {
  readonly colour: Rgb;
  /** The share of its pixels that are alike. */
  readonly uniformity: number;
}

function pieceOf(pixels: Pixels, box: readonly [number, number, number, number]): Piece {
  const colours = pixelsIn(pixels, box);
  const colour = median(colours);
  const alike = colours.filter((one) => distance(one, colour) <= ALIKE).length;
  return { colour, uniformity: alike / colours.length };
}

type Edges = readonly (readonly [Piece, Piece])[];

/** The left and right piece of each band. */
function edgesOf(pixels: Pixels): Edges {
  const { width, height } = pixels;
  const strip = Math.max(2, Math.round(width * EDGE));
  return Array.from({ length: BANDS }, (_, band) => {
    const top = Math.floor((band * height) / BANDS);
    const bottom = Math.max(top + 1, Math.floor(((band + 1) * height) / BANDS));
    return [
      pieceOf(pixels, [0, top, strip, bottom]),
      pieceOf(pixels, [width - strip, top, width, bottom]),
    ] as const;
  });
}

const isBackdrop = ({ uniformity }: Piece) => uniformity >= UNIFORM;
const isBlack = (piece: Piece) => isBackdrop(piece) && Math.max(...piece.colour) <= BLACK;
/** Whether black is most of these pieces. */
const mostlyBlack = (pieces: readonly Piece[]) =>
  pieces.filter(isBlack).length >= pieces.length * MOSTLY;

/** The colour of a band where both sides show the same backdrop; null elsewhere. */
function agreed([left, right]: readonly [Piece, Piece]): Rgb | null {
  if (!isBackdrop(left) || !isBackdrop(right)) return null;
  if (distance(left.colour, right.colour) > ALIKE) return null;
  return mix(left.colour, right.colour, 0.5);
}

const mix = (a: Rgb, b: Rgb, part: number): Rgb => [
  a[0] + (b[0] - a[0]) * part,
  a[1] + (b[1] - a[1]) * part,
  a[2] + (b[2] - a[2]) * part,
];

/** A colour for every band: those missing run evenly between those there are around them. */
function filled(bands: readonly (Rgb | null)[]): Rgb[] {
  const known = bands.flatMap((colour, at) => (colour ? [{ colour, at }] : []));
  return bands.map((_, band) => {
    const before = known.findLast(({ at }) => at <= band);
    const after = known.find(({ at }) => at >= band);
    const [from, to] = [before ?? after, after ?? before];
    if (!from || !to) return [0, 0, 0];
    const part = to.at === from.at ? 0 : (band - from.at) / (to.at - from.at);
    return mix(from.colour, to.colour, part);
  });
}

/** Each band by the middle of it and its neighbours, so that one odd band does not count. */
const smoothed = (bands: readonly Rgb[]): Rgb[] =>
  bands.map((_, band) =>
    median(
      [-2, -1, 0, 1, 2].map(
        (step) => bands[Math.min(bands.length - 1, Math.max(0, band + step))] ?? [0, 0, 0],
      ),
    ),
  );

/**
 * The agreed bands less those that are not the backdrop, such as shoulders that reach both edges:
 * the longest stretch that changes gently is, and so are those that carry on from it.
 */
function continuous(bands: readonly (Rgb | null)[]): (Rgb | null)[] {
  const seen = bands.flatMap((colour, at) => (colour ? [{ colour, at }] : []));
  type Band = (typeof seen)[number];
  const follows = (a: Band, b: Band) =>
    distance(a.colour, b.colour) <= JUMP + DRIFT * (Math.abs(a.at - b.at) - 1);

  const stretches: Band[][] = [];
  for (const band of seen) {
    const stretch = stretches.at(-1);
    const last = stretch?.at(-1);
    if (stretch && last && follows(last, band)) stretch.push(band);
    else stretches.push([band]);
  }
  const main = stretches.reduce((a, b) => (b.length > a.length ? b : a), []);
  const kept = [...main];
  const from = stretches.indexOf(main);
  for (const stretch of stretches.slice(from + 1)) {
    const [end, start] = [kept.at(-1), stretch[0]];
    if (end && start && follows(end, start)) kept.push(...stretch);
  }
  for (const stretch of stretches.slice(0, from).toReversed()) {
    const [start, end] = [kept[0], stretch.at(-1)];
    if (start && end && follows(end, start)) kept.unshift(...stretch);
  }
  return bands.map((_, at) => kept.find((band) => band.at === at)?.colour ?? null);
}

/** The share of the bands of a side that are backdrop. */
const wholeness = (edges: Edges, side: 0 | 1) =>
  edges.filter((band) => isBackdrop(band[side])).length / edges.length;

/** One side by itself, less what is not its backdrop. */
const sideOf = (edges: Edges, side: 0 | 1): Rgb[] =>
  filled(continuous(edges.map((band) => (isBackdrop(band[side]) ? band[side].colour : null))));

/** Both sides are clean all the way down and near in colour: the light comes from one of them. */
function isLitFromASide(edges: Edges): boolean {
  if (wholeness(edges, 0) < WHOLE || wholeness(edges, 1) < WHOLE) return false;
  const middle = (side: 0 | 1) => median(edges.map((band) => band[side].colour));
  return distance(middle(0), middle(1)) <= LIT;
}

/**
 * The colour of the backdrop band by band. Where the sides differ, hair or an arm is at one of
 * them: the side nearest to what the bands around show is taken.
 */
function backdropOf(edges: Edges): { bands: Rgb[]; busy: boolean } {
  const both = continuous(edges.map(agreed));
  const uniform = edges.flat().filter(isBackdrop).length / (edges.length * 2);
  const busy = uniform < ENOUGH_UNIFORM;

  if (both.filter(Boolean).length / edges.length < ENOUGH_AGREED) {
    if (isLitFromASide(edges)) {
      const [left, right] = [sideOf(edges, 0), sideOf(edges, 1)];
      const halves = left.map((colour, band) => mix(colour, right[band] ?? colour, 0.5));
      return { bands: smoothed(halves), busy };
    }
    // With the sides never agreeing, the calmer one is all there is to go by.
    const side = wholeness(edges, 0) >= wholeness(edges, 1) ? 0 : 1;
    return { bands: smoothed(edges.map((band) => band[side].colour)), busy: true };
  }

  const reference = filled(both);
  const bands = edges.map((pieces, band) => {
    const expected = reference[band] ?? [0, 0, 0];
    const nearest = pieces
      .filter(isBackdrop)
      .map(({ colour }) => colour)
      .toSorted((a, b) => distance(a, expected) - distance(b, expected))[0];
    return both[band] ?? (nearest && distance(nearest, expected) <= ALIKE ? nearest : expected);
  });
  return { bands: smoothed(bands), busy };
}

const topOf = (edges: Edges) => edges.slice(0, TOP).flat();

/**
 * Black that is most of the edges but not their top is a floor or a dress, not the backdrop: it
 * is left out, as anything else is that stands before it.
 */
function withoutBlackInFront(edges: Edges): Edges {
  if (!mostlyBlack(edges.flat()) || mostlyBlack(topOf(edges))) return edges;
  const hidden = (piece: Piece) => (isBlack(piece) ? { ...piece, uniformity: 0 } : piece);
  return edges.map(([left, right]) => [hidden(left), hidden(right)] as const);
}

/**
 * The black of a black backdrop that hair, shoulders or skin reach into, coming out of the dark
 * so gently that band by band they would pass for a gradient. Null where the edges are not so.
 */
function blackBehind(edges: Edges): Rgb | null {
  const pieces = edges.flat();
  if (!mostlyBlack(pieces) || !mostlyBlack(topOf(edges))) return null;
  const colour = median(pieces.filter(isBlack).map((piece) => piece.colour));
  const lit = pieces.some((piece) => distance(piece.colour, colour) > NOT_ITS_SHADE);
  return lit ? colour : null;
}

export interface Edged {
  readonly paper: Paper;
  /** The one colour of the backdrop, for where `paper` leaves nothing to write with. */
  readonly flat: Paper;
  readonly busy: boolean;
}

export function paperOfEdges(pixels: Pixels): Edged {
  const edges = edgesOf(pixels);
  const black = blackBehind(edges);
  if (black) {
    const paper = flatPaper(colourOf(black));
    return { paper, flat: paper, busy: false };
  }
  const seen = backdropOf(edges);
  const behind = withoutBlackInFront(edges);
  // What is left out stands before the backdrop, and makes its edges no busier.
  const bands = behind === edges ? seen.bands : backdropOf(behind).bands;
  const { busy } = seen;
  const whole = median(bands);
  const flat = flatPaper(colourOf(whole));
  // Edges that are no backdrop make no gradient worth having: busy places take a flat paper.
  if (busy || bands.every((band) => distance(band, whole) <= FLAT)) {
    return { paper: flat, flat, busy };
  }
  const paper = createPaper('vertical', stopsFor(bands));
  if (!paper.ok) throw new Error(paper.error);
  return { paper: paper.value, flat, busy };
}

/** The first and last bands, and then whichever the blend between the chosen ones misses most. */
function stopsFor(bands: readonly Rgb[]): Stop[] {
  const last = bands.length - 1;
  const at = (band: number) => Math.round((band * 100) / last);
  const chosen = [0, last];
  while (chosen.length < STOPS) {
    const fitted = filled(bands.map((colour, band) => (chosen.includes(band) ? colour : null)));
    const misses = bands.map((colour, band) => distance(colour, fitted[band] ?? colour));
    const worst = Math.max(...misses);
    if (worst <= FITS) break;
    chosen.push(misses.indexOf(worst));
  }
  return chosen
    .sort((a, b) => a - b)
    .map((band) => ({ colour: colourOf(bands[band] ?? [0, 0, 0]), position: at(band) }));
}
