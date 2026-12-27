/** Asks before a page is left with something on it that would be lost. */
import { fieldsOf } from './dom';

/** What a form would send that would be lost, to tell whether it has changed. */
const contents = (form: HTMLFormElement): string => {
  const fields = fieldsOf(form);
  return form.matches('[data-credits]') ? namedRows(fields) : fields.toString();
};

/** The rows of credits that have a name: an empty one is nothing, whatever its role says. */
function namedRows(fields: URLSearchParams): string {
  const roles = fields.getAll('role');
  const rows = fields.getAll('name').map((name, row) => [roles[row], name] as const);
  return JSON.stringify(rows.filter(([, name]) => name.trim() !== ''));
}

/** What the server sent back because it would not save it. */
const refused = (form: HTMLFormElement) =>
  form.querySelector('[aria-invalid="true"], .error') !== null;

export interface Forms {
  /** Whether leaving would lose something of this form. */
  unsaved(form: HTMLFormElement): boolean;
  /** What the form holds now is what is stored: the script saved it. */
  saved(form: HTMLFormElement): void;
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
    saved: (form) => {
      loaded.set(form, contents(form));
    },
  };
}
