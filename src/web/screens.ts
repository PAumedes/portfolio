/**
 * Screens taller than wide, or square: phones and upright tablets. The home page shows one
 * photo there, under its title. The stylesheet writes it `(--upright)`, and its negation
 * `(--landscape)`; scripts/build-client.ts puts this query in their place.
 */
export const UPRIGHT = '(max-aspect-ratio: 1/1)';
