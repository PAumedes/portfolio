/**
 * Puts a list in order by dragging, with a mouse, a pen or a finger. A list that names an address
 * saves its order once, on the drop; one that names none is saved with its form. The buttons that move stay the way of a keyboard. The listeners are on the page, so
 * that a list an upload replaces needs none of its own.
 */
import { WORDS } from '../../admin/words';
import { ask } from './ask';
import { gesture, HOLD } from './drag-gesture';
import { element, number } from './dom';

/** This near the top or bottom of the screen, a drag scrolls the page. */
const EDGE = 60;
const SCROLL_STEP = 12;

/**
 * What an item of a list is dragged by: what says so, or else a link of it that does not lead to
 * a page of its own. Its buttons are for pressing.
 */
const handleOf = (target: EventTarget | null) =>
  target instanceof Element
    ? target.closest('[data-reorder] > li :is([data-handle], a:not(.edit))')
    : null;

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
    else if (before.some((one, place) => list.children[place] !== one)) {
      if (list.dataset.reorder) void save(list, before);
      else moved(list, item);
    }
  };

  document.addEventListener('pointerdown', (event) => {
    if (press || event.button !== 0 || !(event.target instanceof Element)) return;
    const item = handleOf(event.target)?.closest<HTMLElement>('[data-reorder] > li');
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
  const onItem = (target: EventTarget | null) => handleOf(target) !== null;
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

/** Says to the form that what it holds changed, as a field typed in does. */
function moved(list: HTMLElement, item: HTMLElement): void {
  number(list);
  for (const name of ['input', 'change']) item.dispatchEvent(new Event(name, { bubbles: true }));
}

/** The list scrolls with its panel where that scrolls, and else with the page. */
function scrollAtEdge(list: HTMLElement, y: number): void {
  const panel = list.closest<HTMLElement>('.panel');
  const own = panel && panel.scrollHeight > panel.clientHeight ? panel : null;
  const { top, bottom } = own?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight };
  const step = y < top + EDGE ? -SCROLL_STEP : y > bottom - EDGE ? SCROLL_STEP : 0;
  if (step) (own ?? window).scrollBy(0, step);
}

/** Moves the dragged item to the place of the one under the pointer. */
function moveTo(list: HTMLElement, item: HTMLElement, x: number, y: number): void {
  scrollAtEdge(list, y);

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
  const reply = await ask<{ error?: string }>(
    (to, init) => fetch(to, init),
    list.dataset.reorder ?? '',
    {
      body: new URLSearchParams(ids),
    },
  );
  if (reply.ok) {
    said.setAttribute('role', 'status');
    said.className = 'saved';
    said.textContent = WORDS.saved;
    return;
  }
  const problem =
    'failure' in reply ? WORDS.order[reply.failure] : (reply.body.error ?? WORDS.failed);
  list.append(...before);
  number(list);
  said.setAttribute('role', 'alert');
  said.className = 'error';
  said.textContent = problem;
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
