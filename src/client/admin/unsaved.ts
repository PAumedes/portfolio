/** Asks before a page is left with something on it that would be lost. */
import { fieldsOf } from './dom';

/** What a form would send that would be lost, to tell whether it has changed. */
const contents = (form: HTMLFormElement): string => {
  const fields = fieldsOf(form);
  if (form.matches('[data-credits]')) return namedRows(fields);
  // By name, so that a field taken into use does not count by where it is.
  fields.sort();
  return fields.toString();
};

/** `loaded` with the fields of these names as the form has them now. */
function withSaved(loaded: string, form: HTMLFormElement, names: RegExp): string {
  const kept = [...new URLSearchParams(loaded)].filter(([name]) => !names.test(name));
  const saved = [...fieldsOf(form)].filter(([name]) => names.test(name));
  const fields = new URLSearchParams([...kept, ...saved]);
  fields.sort();
  return fields.toString();
}

/** The rows of credits that have a name: an empty one is nothing, whatever is ticked in it. */
function namedRows(fields: URLSearchParams): string {
  const numbers = fields.getAll('row');
  const rows = fields
    .getAll('name')
    .map((name, row) => [fields.getAll(`roles-${numbers[row] ?? ''}`), name] as const);
  return JSON.stringify(rows.filter(([, name]) => name.trim() !== ''));
}

/** The fields of these names among those of `contents`. */
const named = (contents: string, names: RegExp) =>
  new URLSearchParams(
    [...new URLSearchParams(contents)].filter(([name]) => names.test(name)),
  ).toString();

/** What the server sent back because it would not save it. */
const refused = (form: HTMLFormElement) =>
  form.querySelector('[aria-invalid="true"], .error') !== null;

export interface Forms {
  /** Whether leaving would lose something of this form. */
  unsaved(form: HTMLFormElement): boolean;
  /** Whether any field of these names has been changed by hand. */
  changed(form: HTMLFormElement, names: RegExp): boolean;
  /** What the form holds now in the fields of these names is stored: the script saved it. */
  saved(form: HTMLFormElement, names: RegExp): void;
}

/** `busy` says whether something is still under way. */
export function guardUnsaved(busy: () => boolean): Forms {
  const forms = [...document.querySelectorAll<HTMLFormElement>('form[method="post"]')];
  const loaded = new Map(forms.map((form) => [form, contents(form)]));
  const unsaved = (form: HTMLFormElement) => refused(form) || contents(form) !== loaded.get(form);

  // The form being sent is not lost by leaving: it is what is being saved.
  let sending: EventTarget | null = null;
  document.addEventListener('submit', (event) => {
    sending = event.target;
  });
  window.addEventListener('beforeunload', (event) => {
    const lost = busy() || forms.some((form) => form !== sending && unsaved(form));
    sending = null;
    if (lost) event.preventDefault();
  });
  return {
    unsaved,
    changed: (form, names) => named(contents(form), names) !== named(loaded.get(form) ?? '', names),
    saved: (form, names) => {
      loaded.set(form, withSaved(loaded.get(form) ?? '', form, names));
    },
  };
}
