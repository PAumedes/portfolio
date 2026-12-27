/** A paper as the fields of a form give it: a direction, and a colour and a position per row. */
import { parseColour } from './colour';
import { createPaper, type Direction, type Paper, type Stop } from './paper';

/** The most a paper takes, and so the most rows that are read. */
export const MAXIMUM_ROWS = 16;

export interface Fields {
  get(name: string): string | null;
  has(name: string): boolean;
}

export type PaperProblem = 'direction' | 'colour' | 'positions';

export type ReadPaper =
  | { readonly ok: true; readonly value: Paper }
  | { readonly ok: false; readonly field: string; readonly problem: PaperProblem };

/** The fields that read back as `paper`, by name. */
export function fieldsOfPaper({ direction, stops }: Paper): Record<string, string> {
  const rows = stops.flatMap(({ colour, position }, row) => [
    ...(row > 0 ? [[`use${row}`, 'on']] : []),
    [`colour${row}`, colour],
    [`position${row}`, String(position)],
  ]);
  return Object.fromEntries([['direction', direction], ...rows]) as Record<string, string>;
}

/** The first row is always in use; each other when its `use` box is ticked. */
export function paperFromFields(values: Fields): ReadPaper {
  const direction = values.get('direction');
  if (direction !== 'vertical' && direction !== 'horizontal') {
    return { ok: false, field: 'direction', problem: 'direction' };
  }
  const rows = Array.from({ length: MAXIMUM_ROWS }, (_, row) => row).filter(
    (row) => row === 0 || values.has(`use${row}`),
  );
  const stops: Stop[] = [];
  for (const [place, row] of rows.entries()) {
    const colour = parseColour(values.get(`colour${row}`) ?? '');
    if (!colour.ok) return { ok: false, field: `colour${row}`, problem: 'colour' };
    const evenly = rows.length > 1 ? Math.round((place * 100) / (rows.length - 1)) : 0;
    stops.push({
      colour: colour.value,
      position: positionOf(values.get(`position${row}`), evenly),
    });
  }
  return paperOf(direction, stops);
}

/** What is typed, or the even place when nothing is. NaN is no position, and is refused. */
function positionOf(typed: string | null, evenly: number): number {
  return typed?.trim() ? Number(typed) : evenly;
}

function paperOf(direction: Direction, stops: readonly Stop[]): ReadPaper {
  const paper = createPaper(direction, stops);
  return paper.ok ? paper : { ok: false, field: 'paper', problem: 'positions' };
}
