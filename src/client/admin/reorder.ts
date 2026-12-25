/**
 * Puts a list in order by dragging, with a mouse, a pen or a finger, and saves the order once, on
 * the drop. The buttons that move stay the way of a keyboard. The listeners are on the page, so
 * that a list an upload replaces needs none of its own.
 */
import { WORDS } from '../../admin/words';
import { gesture, HOLD } from './drag-gesture';
import { element } from './dom';

/** This near the top or bottom of the screen, a drag scrolls the page. */
const EDGE = 60;
const SCROLL_STEP = 12;

interface Press {
  readonly pointer: number;
  readonly type: string;
  readonly list: HTMLElement;
  readonly item: HTMLElement;
  readonly start: { x: number; y: number };
  readonly since: number;
  /** The order before, while the item is dragged. */
  before: Element[] | null;
  timer: number;
}

export function dragToOrder(): void {
  let press: Press | null = null;
  // The click that ends a drag is not a wish to follow the link it began on.
  let dragged = false;

  const lift = (held: Press) => {
    held.before = [...held.list.children];
    held.item.classList.add('dragged');
  };

  const end = (drop: boolean) => {
    if (!press) return;
    const { list, item, before, timer } = press;
    window.clearTimeout(timer);
    press = null;
    if (!before) return;
    item.classList.remove('dragged');
    dragged = true;
    // The click comes at once, if it comes.
    window.setTimeout(() => (dragged = false));
    if (!drop) list.append(...before);
    else if (before.some((one, place) => list.children[place] !== one)) void save(list, before);
  };

  document.addEventListener('pointerdown', (event) => {
    if (press || event.button !== 0 || !(event.target instanceof Element)) return;
    // By the link of an item: its buttons are for pressing.
    const item = event.target.closest('a')?.closest<HTMLElement>('[data-reorder] > li');
    const list = item?.parentElement;
    if (!item || !list) return;
    const held: Press = {
      pointer: event.pointerId,
      type: event.pointerType,
      list,
      item,
      start: { x: event.clientX, y: event.clientY },
      since: event.timeStamp,
      before: null,
      timer: 0,
    };
    if (held.type === 'touch') held.timer = window.setTimeout(lift, HOLD, held);
    press = held;
  });

  document.addEventListener('pointermove', (event) => {
    if (!press || event.pointerId !== press.pointer) return;
    if (!press.before) {
      const moved = Math.hypot(event.clientX - press.start.x, event.clientY - press.start.y);
      const meant = gesture(press.type, moved, event.timeStamp - press.since);
      if (meant === 'scroll') end(false);
      else if (meant === 'drag') lift(press);
      return;
    }
    moveTo(press.list, press.item, event.clientX, event.clientY);
  });

  document.addEventListener('pointerup', () => {
    end(true);
  });
  document.addEventListener('pointercancel', () => {
    end(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') end(false);
  });

  // While an item is dragged, the finger does not scroll the page.
  document.addEventListener(
    'touchmove',
    (event) => {
      if (press?.before) event.preventDefault();
    },
    { passive: false },
  );
  // The browser's own drag of a link or a photo, and its menu on a long press, are in the way.
  const onItem = (target: EventTarget | null) =>
    target instanceof Element && target.closest('[data-reorder] > li > a') !== null;
  document.addEventListener('dragstart', (event) => {
    if (onItem(event.target)) event.preventDefault();
  });
  document.addEventListener('contextmenu', (event) => {
    if (press?.type === 'touch' && onItem(event.target)) event.preventDefault();
  });
  document.addEventListener(
    'click',
    (event) => {
      if (dragged && onItem(event.target)) event.preventDefault();
    },
    { capture: true },
  );
}

/** Moves the dragged item to the place of the one under the pointer. */
function moveTo(list: HTMLElement, item: HTMLElement, x: number, y: number): void {
  if (y < EDGE) window.scrollBy(0, -SCROLL_STEP);
  else if (y > window.innerHeight - EDGE) window.scrollBy(0, SCROLL_STEP);

  const under = document.elementFromPoint(x, y)?.closest('li');
  if (!under || under === item || under.parentElement !== list) return;
  const later = item.compareDocumentPosition(under) & Node.DOCUMENT_POSITION_FOLLOWING;
  if (later) under.after(item);
  else under.before(item);
}

async function save(list: HTMLElement, before: readonly Element[]): Promise<void> {
  number(list);
  const said = messageFor(list);
  const ids = [...list.querySelectorAll<HTMLElement>(':scope > li')].map(
    (item): [string, string] => ['ids', item.dataset.item ?? ''],
  );
  let problem: string;
  try {
    const answer = await fetch(list.dataset.reorder ?? '', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      redirect: 'manual',
      body: new URLSearchParams(ids),
    });
    const body = (await answer.json()) as { error?: string };
    if (answer.ok) {
      said.setAttribute('role', 'status');
      said.className = 'saved';
      said.textContent = WORDS.saved;
      return;
    }
    problem = body.error ?? WORDS.failed;
  } catch {
    problem = WORDS.orderSignedOut;
  }
  list.append(...before);
  number(list);
  said.setAttribute('role', 'alert');
  said.className = 'error';
  said.textContent = problem;
}

/** The numbers of a contact sheet follow the places. */
function number(list: HTMLElement): void {
  for (const [place, shown] of list.querySelectorAll('[data-number]').entries()) {
    shown.textContent = String(place + 1);
  }
}

/** The line above a list that says how saving its order went. */
function messageFor(list: HTMLElement): HTMLElement {
  const before = list.previousElementSibling;
  if (before instanceof HTMLElement && before.dataset.said !== undefined) {
    before.textContent = '';
    return before;
  }
  const line = element('p');
  line.dataset.said = '';
  list.before(line);
  return line;
}
