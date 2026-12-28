/**
 * The colours and positions of one response. They come from the database, and the
 * Content-Security-Policy forbids style attributes, so each becomes a class in the one
 * `<style>` element of the page. Only domain values get in.
 */
import type { Colour } from '../domain/colour';
import { isGraded, paperToCss, type Paper } from '../domain/paper';
import type { Photo } from '../domain/photo';
import { QUIET, quietOpacity } from '../domain/quiet-ink';
import { UPRIGHT } from './screens';

export interface Look {
  readonly paper: Paper;
  readonly ink: Colour;
}

export class Theme {
  private readonly classes = new Map<string, string>();
  private readonly rules: string[] = [];

  /** A paper with its ink, optionally with another look on upright screens. */
  look(look: Look, upright: Look = look): string {
    return this.classFor(declarations(look), declarations(upright));
  }

  /** The ink alone, for something that lies on a paper. */
  ink(ink: Colour, upright: Colour = ink): string {
    return this.classFor(`color:${ink}`, `color:${upright}`);
  }

  /**
   * The shape of a photo, and the point of it that stays visible when cropped; optionally of
   * another one that upright screens show in its place.
   */
  photo(photo: Photo, upright: Photo = photo): string {
    return this.classFor(shape(photo), shape(upright));
  }

  /** The shapes of photos standing side by side, added up: what their one height comes from. */
  row(photos: readonly Photo[]): string {
    const ratios = photos.reduce((sum, { width, height }) => sum + width / height, 0);
    return this.classFor(`--ratios:${ratios.toFixed(4)}`);
  }

  /** The number of letters of the longest word of a title, which sets how large it can be. */
  longestWord(title: string): string {
    const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
    return this.classFor(`--longest:${longest}`);
  }

  /** The strip of the screen that segment `index` of `count` covers, for its drop. */
  segment(index: number, count: number): string {
    const part = (segments: number) => `${((segments / count) * 100).toFixed(3)}%`;
    return this.classFor(`--left:${part(index)};--right:${part(count - index - 1)}`);
  }

  /** How far a single photo fades into its paper at each side. */
  feather(percent: number): string {
    return this.classFor(`--feather-width:${percent}%`);
  }

  css(): string {
    return this.rules.join('');
  }

  private classFor(rule: string, upright: string = rule): string {
    const key = `${rule}|${upright}`;
    let name = this.classes.get(key);
    if (!name) {
      name = `t${this.classes.size}`;
      this.classes.set(key, name);
      this.rules.push(`.${name}{${rule}}`);
      if (upright !== rule) this.rules.push(`@media ${UPRIGHT}{.${name}{${upright}}}`);
    }
    return name;
  }
}

function shape({ width, height, focus }: Photo): string {
  return `--ratio:${(width / height).toFixed(4)};--focus:${focus.x}% ${focus.y}%`;
}

/**
 * The first and last colours let the stylesheet lay a gradient over only part of an element and
 * continue it flat, which is how it meets the edges of a photo.
 */
function declarations({ paper, ink }: Look): string {
  const [first, last] = [paper.stops.at(0)?.colour, paper.stops.at(-1)?.colour];
  const css = paperToCss(paper);
  const graded = isGraded(paper) ? `;--paper:${css};--paper-top:${first};--paper-end:${last}` : '';
  // The stylesheet has the usual one.
  const opacity = quietOpacity(ink, paper);
  const quiet = opacity > QUIET ? `;--quiet:${opacity}` : '';
  return `background:${css};color:${ink}${graded}${quiet}`;
}
