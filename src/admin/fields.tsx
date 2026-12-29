/** The fields of the forms. Each has a label in sight, and its error beside it. */
import type { Child } from 'hono/jsx';

/** A form that was refused: what was typed in it, and what is wrong with which field. */
export interface Refused {
  readonly values: URLSearchParams;
  readonly errors: Readonly<Record<string, string>>;
}

/**
 * What the fields of one form show: what is stored, or after a refusal what was typed. `id` sets
 * apart the fields of forms that are on a page more than once.
 */
export class Form {
  constructor(
    readonly id: string,
    private readonly refused: Refused | null = null,
    private readonly index = 0,
  ) {}

  /** The fields of one row of a form that repeats their names; its errors are `name:row`. */
  row(row: number): Form {
    const errors = Object.entries(this.refused?.errors ?? {}).flatMap(([field, error]) => {
      const [name, at] = field.split(':');
      return name !== undefined && at === String(row) ? [[name, error] as const] : [];
    });
    const refused = this.refused && {
      values: this.refused.values,
      errors: Object.fromEntries(errors),
    };
    return new Form(`${this.id}-${row}`, refused, row);
  }

  text(name: string, stored: string): string {
    return this.refused ? (this.refused.values.getAll(name)[this.index] ?? '') : stored;
  }

  ticked(name: string, stored: boolean): boolean {
    return this.refused ? this.refused.values.has(name) : stored;
  }

  /** Whether this value of a name that several fields share is among those typed. */
  includes(name: string, value: string, stored: boolean): boolean {
    return this.refused ? this.refused.values.getAll(name).includes(value) : stored;
  }

  error(name: string): string | undefined {
    return this.refused?.errors[name];
  }

  idOf(name: string): string {
    return `${this.id}-${name}`;
  }

  /** What ties a field to its hint and error. */
  describing(name: string, hint?: Child) {
    const error = this.error(name);
    const ids = [hint && `${this.idOf(name)}-hint`, error && `${this.idOf(name)}-error`];
    return {
      id: this.idOf(name),
      name,
      'aria-describedby': ids.filter(Boolean).join(' ') || undefined,
      'aria-invalid': error ? ('true' as const) : undefined,
    };
  }
}

export function Problem({ form, name }: { form: Form; name: string }) {
  const error = form.error(name);
  if (!error) return null;
  return (
    <p class="error" id={`${form.idOf(name)}-error`}>
      {error}
    </p>
  );
}

interface FieldProps {
  readonly form: Form;
  readonly name: string;
  readonly label: Child;
  readonly hint?: Child;
}

function Labelled({ form, name, label, hint, children }: FieldProps & { children: Child }) {
  return (
    <div class="field">
      <label for={form.idOf(name)}>{label}</label>
      {children}
      {hint && (
        <p class="hint" id={`${form.idOf(name)}-hint`}>
          {hint}
        </p>
      )}
      <Problem form={form} name={name} />
    </div>
  );
}

export function TextField(props: FieldProps & { stored: string; type?: string; list?: string }) {
  const { form, name, stored, type = 'text', hint, list } = props;
  return (
    <Labelled {...props}>
      <input
        type={type}
        list={list}
        {...form.describing(name, hint)}
        value={form.text(name, stored)}
      />
    </Labelled>
  );
}

export function TextArea(props: FieldProps & { stored: string; lang?: string }) {
  const { form, name, stored, hint, lang } = props;
  return (
    <Labelled {...props}>
      <textarea rows={8} lang={lang} {...form.describing(name, hint)}>
        {form.text(name, stored)}
      </textarea>
    </Labelled>
  );
}

export function NumberField(props: FieldProps & { stored: string; max: number; step?: 'any' }) {
  const { form, name, stored, hint, max, step } = props;
  return (
    <Labelled {...props}>
      <input
        type="number"
        inputmode="numeric"
        min={0}
        max={max}
        step={step}
        {...form.describing(name, hint)}
        value={form.text(name, stored)}
      />
    </Labelled>
  );
}

export function SelectField(
  props: FieldProps & { stored: string; options: readonly (readonly [string, string])[] },
) {
  const { form, name, stored, options, hint } = props;
  const chosen = form.text(name, stored);
  return (
    <Labelled {...props}>
      <select {...form.describing(name, hint)}>
        {options.map(([value, label]) => (
          <option value={value} selected={value === chosen}>
            {label}
          </option>
        ))}
      </select>
    </Labelled>
  );
}

export function Checkbox(props: {
  form: Form;
  name: string;
  label: string;
  stored: boolean;
  id?: string;
}) {
  const { form, name, label, stored, id = form.idOf(name) } = props;
  return (
    <label class="check" for={id}>
      <input type="checkbox" id={id} name={name} checked={form.ticked(name, stored)} />
      {label}
    </label>
  );
}

export function ColourField(props: FieldProps & { stored: string }) {
  const { form, name, stored, hint } = props;
  return (
    <Labelled {...props}>
      <input type="color" {...form.describing(name, hint)} value={form.text(name, stored)} />
    </Labelled>
  );
}

export function RangeField(props: FieldProps & { stored: number }) {
  const { form, name, stored, hint } = props;
  return (
    <Labelled {...props}>
      <input
        type="range"
        min={0}
        max={100}
        {...form.describing(name, hint)}
        value={form.text(name, String(stored))}
      />
    </Labelled>
  );
}
