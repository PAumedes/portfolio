/** Asks before a page is left with something on it that would be lost. */

/** What a form would send, to tell whether it has changed. */
const contents = (form: HTMLFormElement): string =>
  JSON.stringify(
    [...new FormData(form)].map(([name, value]) => [name, typeof value === 'string' ? value : '']),
  );

/** What the server sent back because it would not save it. */
const refused = (form: HTMLFormElement) =>
  form.querySelector('[aria-invalid="true"], .error') !== null;

/** `busy` says whether something is still under way. */
export function guardUnsaved(busy: () => boolean): void {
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
}
