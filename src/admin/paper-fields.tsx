/** The fields of a paper: a direction, and a colour and a position for each stop. */
import { parseColour } from '../domain/colour';
import { createPaper, type Direction, type Paper, type Stop } from '../domain/paper';
import { fail, type Result } from '../domain/result';
import { Checkbox, ColourField, Form, NumberField, Problem } from './fields';
import { WORDS } from './words';

/** The rows on offer. A paper that already has more colours shows all of them. */
const ROWS = 4;
/** The most a paper takes, and so the most rows that are read. */
const MOST = 16;
const BLANK = '#ffffff';

export function PaperFields({ form, paper }: { form: Form; paper: Paper | null }) {
  const words = WORDS.look;
  const stops = paper?.stops ?? [];
  const typed = Array.from({ length: MOST }, (_, row) => row).findLast((row) =>
    form.ticked(`use${row}`, false),
  );
  const rows = Array.from(
    { length: Math.max(ROWS, stops.length, (typed ?? 0) + 1) },
    (_, row) => row,
  );
  const inUse = (row: number) => row === 0 || form.ticked(`use${row}`, row < stops.length);
  const used = rows.filter(inUse);
  const unused = rows.filter((row) => !inUse(row));
  return (
    <fieldset class="paper" data-paper aria-describedby={form.idOf('paper-hint')}>
      <legend>{words.paper}</legend>
      <p class="hint" id={form.idOf('paper-hint')}>
        {words.paperHint}
      </p>
      <fieldset class="choices">
        <legend>{words.direction}</legend>
        {(['vertical', 'horizontal'] as const).map((direction) => (
          <label class="check">
            <input
              type="radio"
              name="direction"
              value={direction}
              checked={form.text('direction', paper?.direction ?? 'vertical') === direction}
            />
            {words.directions[direction]}
          </label>
        ))}
        <Problem form={form} name="direction" />
      </fieldset>
      {used.map((row) => (
        <StopFields form={form} row={row} stop={stops[row]} />
      ))}
      {unused.length > 0 && (
        <details class="more-stops">
          <summary>{words.add}</summary>
          {unused.map((row) => (
            <StopFields form={form} row={row} stop={stops[row]} />
          ))}
        </details>
      )}
      <Problem form={form} name="paper" />
    </fieldset>
  );
}

function StopFields({ form, row, stop }: { form: Form; row: number; stop: Stop | undefined }) {
  const words = WORDS.look;
  return (
    <div class="stop" data-stop={row}>
      {row > 0 && (
        <Checkbox
          form={form}
          name={`use${row}`}
          label={words.use(row + 1)}
          stored={stop !== undefined}
        />
      )}
      <ColourField
        form={form}
        name={`colour${row}`}
        label={words.colour(row + 1)}
        stored={stop?.colour ?? BLANK}
      />
      <NumberField
        form={form}
        name={`position${row}`}
        label={words.position(row + 1)}
        stored={stop ? String(stop.position) : ''}
        max={100}
      />
    </div>
  );
}

/** A paper from its fields, or the field that is wrong and why. */
export function readPaper(
  values: URLSearchParams,
): { ok: true; value: Paper } | { ok: false; field: string; error: string } {
  const direction = values.get('direction');
  if (direction !== 'vertical' && direction !== 'horizontal') {
    return { ok: false, field: 'direction', error: WORDS.errors.choice };
  }
  const rows = Array.from({ length: MOST }, (_, row) => row).filter(
    (row) => row === 0 || values.has(`use${row}`),
  );
  const stops: Stop[] = [];
  for (const [place, row] of rows.entries()) {
    const colour = parseColour(values.get(`colour${row}`) ?? '');
    if (!colour.ok) return { ok: false, field: `colour${row}`, error: WORDS.errors.colour };
    const evenly = rows.length > 1 ? Math.round((place * 100) / (rows.length - 1)) : 0;
    stops.push({
      colour: colour.value,
      position: positionOf(values.get(`position${row}`), evenly),
    });
  }
  const paper = paperOf(direction, stops);
  return paper.ok ? paper : { ok: false, field: 'paper', error: WORDS.errors.positions };
}

/** What is typed, or the even place when nothing is. NaN is no position, and is refused. */
function positionOf(typed: string | null, evenly: number): number {
  return typed?.trim() ? Number(typed) : evenly;
}

const paperOf = (direction: Direction, stops: readonly Stop[]): Result<Paper> =>
  stops.length > 0 ? createPaper(direction, stops) : fail(WORDS.errors.positions);
