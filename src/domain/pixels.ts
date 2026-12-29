/** Colours read from the pixels of a photo. */
import { parseColour, type Colour } from './colour';

/** RGBA, four bytes a pixel, row by row, as a canvas gives them. */
export interface Pixels {
  readonly width: number;
  readonly height: number;
  readonly data: ArrayLike<number>;
}

export type Rgb = readonly [number, number, number];

export const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function colourOf([r, g, b]: Rgb): Colour {
  const hex = (channel: number) =>
    Math.round(Math.min(255, Math.max(0, channel)))
      .toString(16)
      .padStart(2, '0');
  const colour = parseColour(`#${hex(r)}${hex(g)}${hex(b)}`);
  if (!colour.ok) throw new Error(colour.error);
  return colour.value;
}

export const rgbOf = (colour: Colour): Rgb => {
  const channel = (at: number) => Number.parseInt(colour.slice(at, at + 2), 16);
  return [channel(1), channel(3), channel(5)];
};

export function pixelsIn(
  { width, data }: Pixels,
  [left, top, right, bottom]: readonly [number, number, number, number],
): Rgb[] {
  const found: Rgb[] = [];
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const at = (y * width + x) * 4;
      found.push([data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0]);
    }
  }
  return found;
}

/** The middle value of each channel, which a few stray pixels do not move. */
export function median(colours: readonly Rgb[]): Rgb {
  const middle = (channel: 0 | 1 | 2) => {
    const values = colours.map((colour) => colour[channel]).sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)] ?? 0;
  };
  return [middle(0), middle(1), middle(2)];
}
