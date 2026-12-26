import { contrastRatio, parseColour, relativeLuminance, type Colour } from './colour';
import { fail, ok, type Result } from './result';

export type Direction = 'horizontal' | 'vertical';

export interface Stop {
  readonly colour: Colour;
  /** Percentage along the gradient, 0 to 100. */
  readonly position: number;
}

/** The colour of a page: a series' studio backdrop. One stop is a flat colour. */
export interface Paper {
  readonly direction: Direction;
  readonly stops: readonly Stop[];
}

const CSS_ANGLE: Record<Direction, string> = { horizontal: '90deg', vertical: '180deg' };
const MINIMUM_CONTRAST = 4.5;
const MAXIMUM_STOPS = 16;

export function createPaper(direction: Direction, stops: readonly Stop[]): Result<Paper> {
  if (stops.length === 0) return fail('A paper needs at least one colour stop');
  if (stops.length > MAXIMUM_STOPS) return fail(`A paper takes at most ${MAXIMUM_STOPS} stops`);
  let previous = 0;
  for (const { position } of stops) {
    if (!(position >= 0 && position <= 100)) return fail('Stop positions go from 0 to 100');
    if (position < previous) return fail('Stop positions must be in ascending order');
    previous = position;
  }
  return ok({ direction, stops: [...stops] });
}

export function flatPaper(colour: Colour): Paper {
  return { direction: 'vertical', stops: [{ colour, position: 0 }] };
}

export function paperToCss({ direction, stops }: Paper): string {
  const [first, ...rest] = stops;
  if (first && rest.length === 0) return first.colour;
  const list = stops.map(({ colour, position }) => `${colour} ${position}%`).join(', ');
  return `linear-gradient(${CSS_ANGLE[direction]}, ${list})`;
}

export function serialisePaper({ direction, stops }: Paper): string {
  return JSON.stringify({ direction, stops });
}

export function parsePaper(json: string): Result<Paper> {
  const data = parseJson(json);
  if (!isRecord(data)) return fail('A paper must be a JSON object');
  const { direction, stops } = data;
  if (direction !== 'horizontal' && direction !== 'vertical') {
    return fail('A paper direction is "horizontal" or "vertical"');
  }
  const parsed = parseStops(stops);
  return parsed.ok ? createPaper(direction, parsed.value) : parsed;
}

function parseStops(data: unknown): Result<Stop[]> {
  if (!Array.isArray(data)) return fail('A paper needs a list of stops');
  const stops: Stop[] = [];
  for (const item of data as unknown[]) {
    const stop = parseStop(item);
    if (!stop.ok) return stop;
    stops.push(stop.value);
  }
  return ok(stops);
}

function parseStop(data: unknown): Result<Stop> {
  if (!isRecord(data)) return fail('A stop must be an object');
  const { colour, position } = data;
  if (typeof colour !== 'string' || typeof position !== 'number') {
    return fail('A stop needs a colour and a numeric position');
  }
  const parsed = parseColour(colour);
  return parsed.ok ? ok({ colour: parsed.value, position }) : parsed;
}

function parseJson(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}

function isRecord(data: unknown): data is Record<string, unknown> {
  return typeof data === 'object' && data !== null;
}

export interface Legibility {
  readonly worstContrast: number;
  /** True when the ink is hard to read somewhere on the paper. A warning, never a block. */
  readonly warning: boolean;
}

export function legibility(ink: Colour, paper: Paper): Legibility {
  const worstContrast = vanishesInABlend(ink, paper.stops)
    ? 1
    : Math.min(...paper.stops.map((stop) => contrastRatio(ink, stop.colour)));
  return { worstContrast, warning: worstContrast < MINIMUM_CONTRAST };
}

/** The one colour that stands for a whole paper: that of the stop nearest its middle. */
export function middleColour({ stops }: Paper): Colour {
  const nearest = stops.toSorted((a, b) => Math.abs(a.position - 50) - Math.abs(b.position - 50));
  // createPaper asks for at least one stop.
  return (nearest[0] as Stop).colour;
}

/** A contrast ratio to one place, rounded down, so that 4.49 is not shown as 4.5. */
export function shownContrast(ratio: number): string {
  return (Math.floor(ratio * 10) / 10).toFixed(1);
}

/** A blend passes every luminance between its two stops, so an ink inside that range disappears. */
function vanishesInABlend(ink: Colour, stops: readonly Stop[]): boolean {
  const target = relativeLuminance(ink);
  return stops.slice(1).some((end, index) => {
    const start = stops[index];
    if (!start || start.position === end.position) return false;
    const [from, to] = [relativeLuminance(start.colour), relativeLuminance(end.colour)];
    return target > Math.min(from, to) && target < Math.max(from, to);
  });
}

/** The luminance above which black reads better on a colour than white does. */
const LIGHT_LUMINANCE = 0.179;

/** Whether the whole paper takes dark ink, and so a multiplied layer. */
export function isLight({ stops }: Paper): boolean {
  return stops.every((stop) => relativeLuminance(stop.colour) > LIGHT_LUMINANCE);
}

/** Whether the colour of the paper changes from top to bottom. */
export function isGraded({ direction, stops }: Paper): boolean {
  return direction === 'vertical' && new Set(stops.map(({ colour }) => colour)).size > 1;
}
