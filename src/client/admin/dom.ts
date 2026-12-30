/** Small steps on the page, shared by the parts of the script. */

/** An element with some text, which is never read as markup. */
export function element<K extends keyof HTMLElementTagNameMap>(
  name: K,
  text = '',
): HTMLElementTagNameMap[K] {
  const made = document.createElement(name);
  made.textContent = text;
  return made;
}

/** What a form would send, without its files. */
export function fieldsOf(form: HTMLFormElement): URLSearchParams {
  const fields = new URLSearchParams();
  for (const [name, value] of new FormData(form)) {
    if (typeof value === 'string') fields.append(name, value);
  }
  return fields;
}

/** Says to a form that what it holds changed, as a field typed in does. */
export function changed(within: Element): void {
  for (const name of ['input', 'change']) within.dispatchEvent(new Event(name, { bubbles: true }));
}

/** The numbers of a contact sheet follow the places. */
export function number(list: HTMLElement): void {
  for (const [place, shown] of list.querySelectorAll('[data-number]').entries()) {
    shown.textContent = String(place + 1);
  }
}
