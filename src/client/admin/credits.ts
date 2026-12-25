/**
 * Another row of credits without saving first. The row is a copy of the last, numbered anew;
 * without the script the same button saves and the page brings an empty row.
 */
import { WORDS } from '../../admin/words';
import { element } from './dom';

export function addPeople(): void {
  const add = document.querySelector('[data-add-person]');
  const rows = add?.closest('form')?.querySelector('ol');
  if (!add || !rows) return;

  // Rows taken out are not numbered again, so that no two ever share a number.
  let last = rows.children.length;
  add.addEventListener('click', (event) => {
    event.preventDefault();
    const model = rows.querySelector('[data-row]');
    if (!model) return;
    last++;
    rows.append(emptyRow(model, last));
    rows.lastElementChild?.querySelector('input')?.focus();
  });
}

function emptyRow(model: Element, number: number): Element {
  const row = model.cloneNode(true) as Element;
  for (const said of row.querySelectorAll('.moves, .error')) said.remove();
  for (const label of row.querySelectorAll('label')) {
    const field = row.querySelector(`#${label.htmlFor}`);
    if (!field) continue;
    field.id = label.htmlFor = `${field.id}-new-${number}`;
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
    const hidden = label.querySelector('.visually-hidden');
    if (hidden) hidden.textContent = WORDS.credits.ofRow(number);
  }
  for (const input of row.querySelectorAll('input')) {
    input.value = '';
    input.removeAttribute('value');
  }
  for (const select of row.querySelectorAll('select')) select.selectedIndex = 0;

  const remove = element('button', WORDS.credits.remove);
  remove.type = 'button';
  const thing = WORDS.credits.rowThing(number);
  remove.setAttribute('aria-label', WORDS.ofThing(WORDS.credits.remove, thing));
  // Focus goes to what is left, and not back to the top of the page.
  remove.addEventListener('click', () => {
    const list = row.parentElement;
    row.remove();
    list?.lastElementChild?.querySelector('input')?.focus();
  });
  const moves = element('span');
  moves.className = 'moves';
  moves.append(remove);
  row.append(moves);
  return row;
}
