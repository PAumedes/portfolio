import { rowsOfCredits, type CreditRow } from '../../../domain/credit-rows';
import { ROLES } from '../../../domain/credits';
import { typedRows } from '../../../domain/draft';
import { Problem, TextField, type Form } from '../../fields';
import { WORDS } from '../../words';
import type { SectionProps } from './editor';

/** The empty row below the credits, to add to them. */
const BLANK: CreditRow = { name: '', roles: [] };

export function CreditsSection({ state, form }: SectionProps) {
  const { series, names, typed } = state;
  const words = WORDS.credits;
  const kept = typed ? typedRows(typed.values) : [...rowsOfCredits(series.credits), BLANK];
  // Never none: the script makes each new row from one.
  const rows = kept.length > 0 ? kept : [BLANK];
  return (
    <section id="credits" data-panel="credits" data-credits aria-labelledby="credits-heading">
      <h2 id="credits-heading">{WORDS.editor.credits}</h2>
      <input type="hidden" name="credits" value="1" />
      <p class="hint">{words.hint}</p>
      <ol class="rows">
        {rows.map((credit, row) => (
          <Row form={form} row={row} credit={credit} />
        ))}
      </ol>
      <datalist id="people">
        {names.map((name) => (
          <option value={name}></option>
        ))}
      </datalist>
      {/* Without the script the page comes back with another row, and nothing saved. */}
      <p>
        <button name="action" value="add" formaction="#credits" data-add-person>
          {words.add}
        </button>
      </p>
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

function Row({ form, row, credit }: { form: Form; row: number; credit: CreditRow }) {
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
        stored={credit.name}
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
              checked={credit.roles.includes(role)}
            />
            <span>{WORDS.roles[role]}</span>
          </label>
        ))}
      </fieldset>
      <Problem form={fields} name="credit" />
      {credit.name !== '' && (
        <span class="moves">
          {actions.map(([action, label]) => (
            <button
              name="action"
              value={`${action}:${row}`}
              formaction="#credits"
              aria-label={WORDS.ofThing(label, words.rowThing(row + 1))}
              data-credit-move={action}
            >
              {label}
            </button>
          ))}
        </span>
      )}
    </li>
  );
}
