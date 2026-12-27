import { rowsOfCredits, type CreditRow } from '../../../domain/credit-rows';
import { ROLES } from '../../../domain/credits';
import { Problem, TextField, type Form } from '../../fields';
import { Saved } from '../../respond';
import { WORDS } from '../../words';
import { formOfSection, type SectionProps } from './editor';

/** The empty row below the credits, to add to them. */
const BLANK_ROWS = 1;

export function CreditsSection({ state }: SectionProps) {
  const { series, names } = state;
  const words = WORDS.credits;
  const form = formOfSection(state, 'credits');
  const typed = state.refused?.section === 'credits' ? state.refused.refused.values : null;
  const stored = rowsOfCredits(series.credits);
  const rows = typed ? typed.getAll('name').length : stored.length + BLANK_ROWS;
  return (
    <section id="credits" aria-labelledby="credits-heading">
      <h2 id="credits-heading">{WORDS.editor.credits}</h2>
      <Saved when={state.saved === 'credits'} />
      <p class="hint">{WORDS.credits.hint}</p>
      <form method="post" action={`/admin/series/${series.id}/credits#credits`} data-credits>
        {/* The first button of a form is the one that Enter presses: this one only saves. */}
        <button class="visually-hidden" name="action" value="save" tabindex={-1} aria-hidden="true">
          {WORDS.editor.saveCredits}
        </button>
        <ol class="rows">
          {Array.from({ length: rows }, (_, row) => (
            <Row
              form={form}
              row={row}
              credit={stored[row]}
              ticked={typed ? typed.getAll(`roles-${row}`) : (stored[row]?.roles ?? [])}
            />
          ))}
        </ol>
        <datalist id="people">
          {names.map((name) => (
            <option value={name}></option>
          ))}
        </datalist>
        {/* Without the script this saves too, and the page comes back with an empty row. */}
        <p>
          <button name="action" value="add" data-add-person>
            {words.add}
          </button>
        </p>
        <button class="primary" name="action" value="save">
          {WORDS.editor.saveCredits}
        </button>
      </form>
    </section>
  );
}

/** A label that reads the same on every row in sight, and says its row to who cannot see it. */
function InRow({ label, row }: { label: string; row: number }) {
  return (
    <>
      {label}
      <span class="visually-hidden">{WORDS.credits.ofRow(row + 1)}</span>
    </>
  );
}

function Row(props: {
  form: Form;
  row: number;
  credit: CreditRow | undefined;
  ticked: readonly string[];
}) {
  const { form, row, credit, ticked } = props;
  const words = WORDS.credits;
  // Each row is a form of its own to the fields, for ids and errors that do not repeat.
  const fields = form.row(row);
  const actions = [
    ['up', WORDS.moveUp],
    ['down', WORDS.moveDown],
    ['remove', words.remove],
  ] as const;
  return (
    <li data-row>
      <input type="hidden" name="row" value={String(row)} />
      <TextField
        form={fields}
        name="name"
        label={<InRow label={words.name} row={row} />}
        stored={credit?.name ?? ''}
        list="people"
      />
      <fieldset
        class="roles"
        aria-describedby={fields.error('credit') ? `${fields.idOf('credit')}-error` : undefined}
      >
        <legend>
          <InRow label={words.roles} row={row} />
        </legend>
        {ROLES.map((role) => (
          <label class="role" for={`${fields.idOf('roles')}-${role}`}>
            <input
              type="checkbox"
              id={`${fields.idOf('roles')}-${role}`}
              name={`roles-${row}`}
              value={role}
              checked={ticked.includes(role)}
            />
            <span>{WORDS.roles[role]}</span>
          </label>
        ))}
      </fieldset>
      <Problem form={fields} name="credit" />
      {credit && (
        <span class="moves">
          {actions.map(([action, label]) => (
            <button
              name="action"
              value={`${action}:${row}`}
              aria-label={WORDS.ofThing(label, words.rowThing(row + 1))}
            >
              {label}
            </button>
          ))}
        </span>
      )}
    </li>
  );
}
