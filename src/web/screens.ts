/**
 * The classes of screen. Every screen is exactly one of phone, tablet and wide. The stylesheet
 * writes each as `(--name)`, and scripts/build-client.ts puts the query in its place.
 */

/** Narrow, whichever way it is held. */
export const PHONE = '(width <= 600px)';
/** Anything wider. It is one condition, so it can be joined to others with `and`. */
export const ROOMY = '(width > 600px)';
/** Wider than a phone, and as tall as wide or taller. */
export const TABLET = `${ROOMY} and (aspect-ratio <= 1/1)`;
/** Wider than a phone, and wider than tall: the only screen where photos share the stage. */
export const WIDE = `${ROOMY} and (aspect-ratio > 1/1)`;
/** Phones and tablets: the home page shows one photo there, under its title. */
export const UPRIGHT = `${PHONE}, ${TABLET}`;
/** Narrower than a small desktop, where the wall has fewer columns and the bar two lines. */
export const COMPACT = '(width <= 1100px)';

export const SCREENS = {
  phone: PHONE,
  roomy: ROOMY,
  tablet: TABLET,
  wide: WIDE,
  upright: UPRIGHT,
  compact: COMPACT,
} as const;
