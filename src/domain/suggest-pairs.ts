/**
 * Ready pairs of paper and ink from the opening photos, to be chosen from. The first is what the
 * backdrop suggests; some take another colour of a photo for their paper.
 */
import type { Colour } from './colour';
import { flatPaper, middleColour, serialisePaper, type Paper } from './paper';
import { colourOf, distance, rgbOf, type Pixels } from './pixels';
import { inksFor, voicesOf } from './suggest-inks';
import { paperOfEdges } from './suggest-paper';

export interface ColourPair {
  readonly paper: Paper;
  readonly ink: Colour;
}

const MOST_PAIRS = 5;
/** How many of the five are on a backdrop, where there are colours for the rest. */
const ON_BACKDROP = 3;
/** Colours closer than this look like one. */
const DISTINCT = 48;

const middleOf = (paper: Paper) => rgbOf(middleColour(paper));
const apart = (a: Paper, b: Paper) => distance(middleOf(a), middleOf(b)) >= DISTINCT;

const differ = (a: ColourPair, b: ColourPair) =>
  apart(a.paper, b.paper) || distance(rgbOf(a.ink), rgbOf(b.ink)) >= DISTINCT;

/** A paper with the inks that can be read on it, the best first. */
interface Inked {
  readonly paper: Paper;
  readonly inks: readonly Colour[];
}

/** The backdrop of a photo: its gradient, or its one colour where no ink reads on that. */
function backdropOf(photo: Pixels): Inked {
  const { paper, flat } = paperOfEdges(photo);
  const inks = inksFor(photo, paper);
  return inks.length > 0 ? { paper, inks } : { paper: flat, inks: inksFor(photo, flat) };
}

/** Other papers: the colours of a photo, each clearly unlike its backdrop. */
function tintsOf(photo: Pixels): Inked[] {
  return voicesOf(photo).map((voice) => {
    const paper = flatPaper(colourOf(voice));
    return { paper, inks: inksFor(photo, paper) };
  });
}

/** Those with inks whose paper is unlike every one before it. */
function distinctPapers(all: readonly Inked[], taken: readonly Inked[] = []): Inked[] {
  const kept: Inked[] = [];
  for (const one of all) {
    const others = [...taken, ...kept];
    if (one.inks.length > 0 && others.every((other) => apart(one.paper, other.paper))) {
      kept.push(one);
    }
  }
  return kept;
}

/** Every pair of these papers: each paper with its first ink, then each with its second. */
function byRank(papers: readonly Inked[]): ColourPair[] {
  const deepest = Math.max(0, ...papers.map(({ inks }) => inks.length));
  return Array.from({ length: deepest }, (_, rank) =>
    papers.flatMap(({ paper, inks }) => {
      const ink = inks[rank];
      return ink === undefined ? [] : [{ paper, ink }];
    }),
  ).flat();
}

export function suggestPairs(photos: readonly Pixels[]): ColourPair[] {
  const backdrops = distinctPapers(photos.map(backdropOf));
  const tints = distinctPapers(photos.flatMap(tintsOf), backdrops);
  const chosen: ColourPair[] = [];
  const take = (from: readonly ColourPair[], upTo: number) => {
    for (const pair of from) {
      if (chosen.length >= upTo) return;
      if (chosen.every((other) => differ(pair, other))) chosen.push(pair);
    }
  };
  const onBackdrops = byRank(backdrops);
  take(onBackdrops, ON_BACKDROP);
  take(byRank(tints), MOST_PAIRS);
  take(onBackdrops, MOST_PAIRS);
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
