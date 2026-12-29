/**
 * Another row of credits without saving first. The row is a copy of the last, numbered anew;
 * without the script the same button saves and the page brings an empty row.
 */
import { WORDS } from '../../admin/words';
import { element } from './dom';

/** The field a row is filled from. */
const NAME_FIELD = 'input[list]';

export function addPeople(): void {
  const add = document.querySelector('[data-add-person]');
  const rows = add?.closest('[data-credits]')?.querySelector('ol');
  if (!add || !rows) return;

  // Rows taken out are not numbered again, so that no two ever share a number.
  let last = rows.children.length;
  add.addEventListener('click', (event) => {
    event.preventDefault();
    const model = rows.querySelector('[data-row]');
    if (!model) return;
    last++;
    rows.append(emptyRow(model, last));
    rows.lastElementChild?.querySelector<HTMLElement>(NAME_FIELD)?.focus();
  });
}

function emptyRow(model: Element, number: number): Element {
  const row = model.cloneNode(true) as Element;
  for (const said of row.querySelectorAll('.moves, .error')) said.remove();
  // Its own number, which the ticked roles are named after.
  const own = row.querySelector<HTMLInputElement>('input[name="row"]');
  if (own) own.value = String(number);
  for (const box of row.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) {
    box.name = `roles-${number}`;
    box.checked = false;
    box.removeAttribute('checked');
  }
  for (const said of row.querySelectorAll('fieldset')) said.removeAttribute('aria-describedby');
  for (const hidden of row.querySelectorAll('.visually-hidden')) {
    hidden.textContent = WORDS.credits.ofRow(number);
  }
  for (const label of row.querySelectorAll('label')) {
    const field = row.querySelector(`#${label.htmlFor}`);
    if (!field) continue;
    field.id = label.htmlFor = `${field.id}-new-${number}`;
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
  }
  for (const input of row.querySelectorAll<HTMLInputElement>(NAME_FIELD)) {
    input.value = '';
    input.removeAttribute('value');
  }

  const remove = element('button', WORDS.credits.remove);
  remove.type = 'button';
  const thing = WORDS.credits.rowThing(number);
  remove.setAttribute('aria-label', WORDS.ofThing(WORDS.credits.remove, thing));
  // Focus goes to what is left, and not back to the top of the page.
  remove.addEventListener('click', () => {
    const list = row.parentElement;
    row.remove();
    list?.lastElementChild?.querySelector<HTMLElement>(NAME_FIELD)?.focus();
  });
  const moves = element('span');
  moves.className = 'moves';
  moves.append(remove);
  row.append(moves);
  return row;
}
