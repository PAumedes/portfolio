/** Asks before a page is left with something on it that would be lost. */
import { fieldsOf } from './dom';

/** What a form would send that would be lost, to tell whether it has changed. */
const contents = (form: HTMLFormElement): string => sorted(compared(form));

/** The fields of a form as they are compared: the credits by their rows. */
function compared(form: HTMLFormElement): URLSearchParams {
  const fields = fieldsOf(form);
  if (form.querySelector('[data-credits]')) asRows(fields);
  return fields;
}

/**
 * Leaves out what a save would not store: the boxes of photos that nobody tapped, which follow
 * what opens by itself; the colours not in use; and an English title that is not asked for.
 */
function asStored(fields: URLSearchParams): void {
  // Said by the script, of itself: nothing is stored of it.
  fields.delete('tapsTold');
  if (fields.get('openingOrder') === '') fields.delete('opens');
  for (const name of [...new Set(fields.keys())]) {
    const row = /^(?:colour|position)([1-9]\d*)$/.exec(name)?.[1];
    if (row && !fields.has(`use${row}`)) fields.delete(name);
  }
  if (fields.has('own_en') && !fields.getAll('own_en').includes('1')) fields.delete('title_en');
}

/** By name, so that a field taken into use does not count by where it is. */
const sorted = (fields: URLSearchParams): string => {
  asStored(fields);
  // A stable sort: the values of one name stay in their order, as the photos of a sheet.
  fields.sort();
  return fields.toString();
};

/** `loaded` with the fields of these names as the form has them now. */
function withSaved(loaded: string, form: HTMLFormElement, names: RegExp): string {
  const kept = [...new URLSearchParams(loaded)].filter(([name]) => !names.test(name));
  const saved = [...compared(form)].filter(([name]) => names.test(name));
  const fields = new URLSearchParams([...kept, ...saved]);
  return sorted(fields);
}

/**
 * The rows of credits that have a name, as one field: an empty one is nothing, whatever is ticked
 * in it, and the number of a row says nothing.
 */
function asRows(fields: URLSearchParams): void {
  const numbers = fields.getAll('row');
  const rows = fields
    .getAll('name')
    .map((name, row) => [fields.getAll(`roles-${numbers[row] ?? ''}`), name] as const);
  for (const name of [...new Set(fields.keys())]) {
    if (name === 'row' || name === 'name' || name.startsWith('roles-')) fields.delete(name);
  }
  fields.append('rows', JSON.stringify(rows.filter(([, name]) => name.trim() !== '')));
}

/** The fields of these names among those of `contents`. */
const named = (contents: string, names: RegExp) =>
  new URLSearchParams(
    [...new URLSearchParams(contents)].filter(([name]) => names.test(name)),
  ).toString();

/** What the server sent back without saving it: refused, or a draft to go on with. */
const refused = (form: HTMLFormElement) =>
  form.hasAttribute('data-unsaved') || form.querySelector('[aria-invalid="true"], .error') !== null;

/** `loaded` with the fields of what the script added to the page from what is stored. */
function withAdded(loaded: string, items: readonly Element[]): string {
  const fields = new URLSearchParams(loaded);
  for (const input of items.flatMap((item) => [...item.querySelectorAll('input')])) {
    const unticked = (input.type === 'checkbox' || input.type === 'radio') && !input.checked;
    if (input.name && !unticked) fields.append(input.name, input.value);
  }
  return sorted(fields);
}

export interface Forms {
  /** Whether leaving would lose something of this form. */
  unsaved(form: HTMLFormElement): boolean;
  /** Whether any field of these names has been changed by hand. */
  changed(form: HTMLFormElement, names: RegExp): boolean;
  /** What the form holds now in the fields of these names is stored: the script saved it. */
  saved(form: HTMLFormElement, names: RegExp): void;
  /** Calls `listener` whenever what would be lost may have changed. */
  onChange(listener: () => void): void;
  /** What is on the page is given up on purpose: leaving it asks nothing more. */
  letGo(): void;
}

/** `busy` says whether something is still under way. */
export function guardUnsaved(busy: () => boolean): Forms {
  const forms = [...document.querySelectorAll<HTMLFormElement>('form[method="post"]')];
  const loaded = new Map(forms.map((form) => [form, contents(form)]));
  const unsaved = (form: HTMLFormElement) => refused(form) || contents(form) !== loaded.get(form);

  // Photos that joined the sheet are stored, so they are nothing to lose.
  document.addEventListener('appended', (event) => {
    const items = (event as CustomEvent<readonly Element[]>).detail;
    for (const form of forms) {
      const within = items.filter((item) => form.contains(item));
      if (within.length) loaded.set(form, withAdded(loaded.get(form) ?? '', within));
    }
  });

  const listeners: (() => void)[] = [];
  // Later, once whatever else follows a change has been done.
  const tell = () => {
    window.setTimeout(() => {
      for (const listener of listeners) listener();
    });
  };
  for (const name of ['input', 'change', 'appended', 'refreshed']) {
    document.addEventListener(name, tell);
  }

  let givenUp = false;
  // The form being sent is not lost by leaving: it is what is being saved.
  let sending: EventTarget | null = null;
  document.addEventListener('submit', (event) => {
    sending = event.target;
  });
  window.addEventListener('beforeunload', (event) => {
    const kept = !givenUp && forms.some((form) => form !== sending && unsaved(form));
    const lost = busy() || kept;
    sending = null;
    if (lost) event.preventDefault();
  });
  return {
    unsaved,
    changed: (form, names) => named(contents(form), names) !== named(loaded.get(form) ?? '', names),
    saved: (form, names) => {
      loaded.set(form, withSaved(loaded.get(form) ?? '', form, names));
      tell();
    },
    onChange: (listener) => {
      listeners.push(listener);
    },
    letGo: () => {
      givenUp = true;
    },
  };
}
