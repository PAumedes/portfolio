/**
 * The colours and positions of one response. They come from the database, and the
 * Content-Security-Policy forbids style attributes, so each becomes a class in the one
 * `<style>` element of the page. Only domain values get in.
 */
import type { Colour } from '../domain/colour';
import { isGraded, paperToCss, type Paper } from '../domain/paper';
import type { Photo } from '../domain/photo';

export interface Look {
  readonly paper: Paper;
  readonly ink: Colour;
}

/** Matches the phone breakpoint of src/client/site.css. */
const PHONE = '(max-width: 600px)';

export class Theme {
  private readonly classes = new Map<string, string>();
  private readonly rules: string[] = [];

  /** A paper with its ink, optionally with another look on phones. */
  look(look: Look, onPhones: Look = look): string {
    return this.classFor(declarations(look), declarations(onPhones));
  }

  /** The ink alone, for something that lies on a paper. */
  ink(ink: Colour, onPhones: Colour = ink): string {
    return this.classFor(`color:${ink}`, `color:${onPhones}`);
  }

  /** The shape of a photo, and the point of it that stays visible when cropped. */
  photo({ width, height, focus }: Photo): string {
    return this.classFor(`--ratio:${(width / height).toFixed(4)};--focus:${focus.x}% ${focus.y}%`);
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

  css(): string {
    return this.rules.join('');
  }

  private classFor(rule: string, onPhones: string = rule): string {
    const key = `${rule}|${onPhones}`;
    let name = this.classes.get(key);
    if (!name) {
      name = `t${this.classes.size}`;
      this.classes.set(key, name);
      this.rules.push(`.${name}{${rule}}`);
      if (onPhones !== rule) this.rules.push(`@media ${PHONE}{.${name}{${onPhones}}}`);
    }
    return name;
  }
}

/**
 * The first and last colours let the stylesheet lay a gradient over only part of an element and
 * continue it flat, which is how it meets the edges of a photo.
 */
function declarations({ paper, ink }: Look): string {
  const [first, last] = [paper.stops.at(0)?.colour, paper.stops.at(-1)?.colour];
  const ends = isGraded(paper) ? `;--paper-top:${first};--paper-end:${last}` : '';
  return `background:${paperToCss(paper)};color:${ink}${ends}`;
}
