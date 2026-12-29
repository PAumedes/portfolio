/** The fields of a paper: a direction, and a colour and a position for each stop. */
import type { Paper, Stop } from '../domain/paper';
import { MAXIMUM_ROWS, paperFromFields, type PaperProblem } from '../domain/paper-fields';
import { Checkbox, ColourField, Form, NumberField, Problem } from './fields';
import { WORDS } from './words';

/** The rows on offer. A paper that already has more colours shows all of them. */
const ROWS = 4;
const BLANK = '#ffffff';

export function PaperFields({ form, paper }: { form: Form; paper: Paper | null }) {
  const words = WORDS.look;
  const stops = paper?.stops ?? [];
  const typed = Array.from({ length: MAXIMUM_ROWS }, (_, row) => row).findLast((row) =>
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
        step="any"
      />
    </div>
  );
}

const PROBLEMS: Record<PaperProblem, string> = {
  direction: WORDS.errors.choice,
  colour: WORDS.errors.colour,
  positions: WORDS.errors.positions,
};

/** A paper from its fields, or the field that is wrong and why. */
export function readPaper(
  values: URLSearchParams,
): { ok: true; value: Paper } | { ok: false; field: string; error: string } {
  const paper = paperFromFields(values);
  return paper.ok ? paper : { ok: false, field: paper.field, error: PROBLEMS[paper.problem] };
}
