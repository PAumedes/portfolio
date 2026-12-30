/**
 * The people credited, added, moved and taken out on the page, to be saved with the rest. Without
 * the script the same buttons send the form and get the page back so, with nothing saved.
 */
import { WORDS } from '../../admin/words';
import { changed, element } from './dom';

/** The field a row is filled from. */
const NAME_FIELD = 'input[list]';

const ACTIONS = [
  ['up', WORDS.moveUp, WORDS.up],
  ['down', WORDS.moveDown, WORDS.down],
  ['remove', WORDS.credits.remove, WORDS.credits.remove],
] as const;

export function editCredits(): void {
  const section = document.querySelector('[data-credits]');
  const list = section?.querySelector('ol');
  const add = section?.querySelector<HTMLElement>('[data-add-person]');
  const model = list?.querySelector('[data-row]')?.cloneNode(true) as Element | undefined;
  if (!section || !list || !add || !model) return;

  // No two rows ever share a number, which their ticked roles are named after.
  let last = Math.max(
    ...[...list.querySelectorAll<HTMLInputElement>('[name="row"]')].map((one) => Number(one.value)),
  );
  /** Nowhere to go up from the first, nor down where nobody is named below. */
  const offer = () => {
    const rows = [...list.querySelectorAll('[data-row]')];
    const named = rows.map((row) => row.querySelector<HTMLInputElement>(NAME_FIELD)?.value !== '');
    for (const [place, row] of rows.entries()) {
      const way = (action: string) =>
        row.querySelector<HTMLElement>(`[data-credit-move="${action}"]`);
      const up = way('up');
      const down = way('down');
      if (up) up.hidden = place === 0;
      if (down) down.hidden = !named.includes(true, place + 1);
    }
  };
  /** Each row has its buttons, named by where it stands. */
  const tidy = () => {
    for (const [place, row] of [...list.querySelectorAll('[data-row]')].entries()) {
      row.querySelector('.moves')?.remove();
      row.append(buttonsOf(place + 1));
      for (const hidden of row.querySelectorAll(
        'label .visually-hidden, legend .visually-hidden',
      )) {
        hidden.textContent = WORDS.credits.ofRow(place + 1);
      }
    }
    offer();
  };

  const act = (action: string, row: Element) => {
    const other = action === 'up' ? row.previousElementSibling : row.nextElementSibling;
    if (action === 'remove') {
      row.remove();
      (other ?? list.lastElementChild)?.querySelector<HTMLElement>(NAME_FIELD)?.focus();
      if (list.children.length === 0) add.focus();
    } else if (other) {
      if (action === 'up') other.before(row);
      else other.after(row);
    }
    tidy();
    // The button pressed is made anew with the rest, and keeps the focus.
    if (action !== 'remove') {
      // Where it can go no further, the way back takes the focus.
      const pressed = row.querySelector<HTMLElement>(`[data-credit-move="${action}"]`);
      const back = action === 'up' ? 'down' : 'up';
      (pressed?.hidden
        ? row.querySelector<HTMLElement>(`[data-credit-move="${back}"]`)
        : pressed
      )?.focus();
    }
  };

  section.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLElement>('[data-add-person], [data-credit-move]');
    if (!button) return;
    event.preventDefault();
    const action = button.dataset.creditMove;
    const row = button.closest('[data-row]');
    if (action && row) act(action, row);
    else {
      const added = emptyRow(model, ++last);
      list.append(added);
      tidy();
      added.querySelector<HTMLElement>(NAME_FIELD)?.focus();
    }
    changed(list);
  });
  section.addEventListener('input', offer);
  tidy();
}

function buttonsOf(place: number): HTMLElement {
  const moves = element('span');
  moves.className = 'moves';
  for (const [action, name, shown] of ACTIONS) {
    const button = element('button', shown);
    button.type = 'button';
    button.dataset.creditMove = action;
    button.setAttribute('aria-label', WORDS.ofThing(name, WORDS.credits.rowThing(place)));
    moves.append(button);
  }
  return moves;
}

function emptyRow(model: Element, number: number): Element {
  const row = model.cloneNode(true) as Element;
  for (const said of row.querySelectorAll('.moves, .error')) said.remove();
  const own = row.querySelector<HTMLInputElement>('input[name="row"]');
  if (own) own.value = String(number);
  for (const box of row.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) {
    box.name = `roles-${number}`;
    box.checked = false;
    box.removeAttribute('checked');
  }
  for (const said of row.querySelectorAll('fieldset')) said.removeAttribute('aria-describedby');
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
  return row;
}
