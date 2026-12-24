import { fail, ok, type Result } from './result';

declare const colourBrand: unique symbol;

/** A colour as lowercase `#rrggbb`. */
export type Colour = string & { readonly [colourBrand]: true };

export function parseColour(input: string): Result<Colour> {
  if (!/^#[0-9a-f]{6}$/i.test(input)) {
    return fail(`"${input}" is not a 6-digit hex colour like #a3125f`);
  }
  return ok(input.toLowerCase() as Colour);
}

/** WCAG 2.x relative luminance. */
export function relativeLuminance(colour: Colour): number {
  return (
    0.2126 * linearChannel(colour, 1) +
    0.7152 * linearChannel(colour, 3) +
    0.0722 * linearChannel(colour, 5)
  );
}

function linearChannel(colour: Colour, offset: number): number {
  const value = Number.parseInt(colour.slice(offset, offset + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2.x contrast ratio, from 1 to 21. */
export function contrastRatio(a: Colour, b: Colour): number {
  const [darker, lighter] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => x - y);
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05);
}
