/**
 * The parts of the editor one at a time, as tabs. The address says which, so that saving, giving
 * up and coming back return to it. Without the script the parts stand one under another.
 */
import { memoryOf } from './memory';

const KEYS: Record<string, (at: number, last: number) => number> = {
  ArrowRight: (at, last) => (at === last ? 0 : at + 1),
  ArrowLeft: (at, last) => (at === 0 ? last : at - 1),
  Home: () => 0,
  End: (_, last) => last,
};

export function tabs(): void {
  const list = document.querySelector('[data-tabs]');
  const form = document.querySelector<HTMLFormElement>('[data-editor-form]');
  if (!list || !form) return;
  const links = [...list.querySelectorAll<HTMLAnchorElement>('[data-tab]')];
  const names = links.map((link) => link.dataset.tab ?? '');
  const panels = [...form.querySelectorAll<HTMLElement>('[data-panel]')];
  const action = form.getAttribute('action') ?? '';
  const memory = memoryOf(form);
  let current = '';

  list.setAttribute('role', 'tablist');
  for (const [at, link] of links.entries()) {
    const name = names[at] ?? '';
    link.id = `tab-${name}`;
    link.setAttribute('role', 'tab');
    link.setAttribute('aria-controls', name);
  }
  for (const panel of panels) {
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `tab-${panel.id}`);
  }
  form.closest('[data-editor]')?.setAttribute('data-tabbed', '');

  const show = (name: string) => {
    current = name;
    for (const [at, link] of links.entries()) {
      const chosen = names[at] === name;
      link.setAttribute('aria-selected', String(chosen));
      link.tabIndex = chosen ? 0 : -1;
    }
    for (const panel of panels) panel.hidden = panel.id !== name;
    memory.write('part', name);
  };
  /** Shows a part that was asked for, at its start, and says so in the address. */
  const open = (name: string) => {
    show(name);
    history.replaceState(history.state, '', `#${name}`);
    form.setAttribute('action', `${action}#${name}`);
    toStart(
      list,
      panels.find((panel) => panel.id === name),
    );
  };

  for (const [at, link] of links.entries()) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      open(names[at] ?? '');
    });
    link.addEventListener('keydown', (event) => {
      const to = KEYS[event.key]?.(at, links.length - 1);
      if (to === undefined) return;
      event.preventDefault();
      open(names[to] ?? '');
      links[to]?.focus();
    });
  }
  document.addEventListener('click', (event) => {
    const link =
      event.target instanceof Element ? event.target.closest('[data-tab-link]') : undefined;
    const name = link?.getAttribute('data-tab-link');
    if (!name) return;
    event.preventDefault();
    open(name);
    links[names.indexOf(name)]?.focus({ preventScroll: true });
  });
  window.addEventListener('hashchange', () => {
    if (names.includes(location.hash.slice(1))) open(location.hash.slice(1));
  });

  const asked = location.hash.slice(1);
  const refused = links.filter((link) => link.hasAttribute('data-refused'));
  const wrong = refused.map((link) => link.dataset.tab ?? '');
  // A part with a problem before any other; then the address; then where it was left.
  const [first] = wrong.length > 0 && !wrong.includes(asked) ? wrong : [];
  if (first) open(first);
  else {
    const name = [asked, memory.read('part') ?? ''].find((one) => names.includes(one));
    if (name && name !== names[0]) open(name);
    else show(names[0] ?? '');
    if (asked && name === asked) open(asked);
  }
  rememberHow(form, memory);
  // Once loaded: going to the part that the address names takes the focus away until then.
  if (new URLSearchParams(location.search).has('saved')) {
    window.addEventListener('load', () => {
      window.setTimeout(() => {
        const link = links[names.indexOf(current)];
        if (!link) return;
        if (memory.read('sent') === 'pointer') quiet(link);
        link.focus({ preventScroll: true });
      });
    });
  }
}

/** Whether the form was sent by the pointer, a finger being one, or by keys. */
function rememberHow(form: HTMLFormElement, memory: ReturnType<typeof memoryOf>): void {
  let by = 'keys';
  for (const [type, how] of [
    ['pointerdown', 'pointer'],
    ['keydown', 'keys'],
  ] as const) {
    document.addEventListener(
      type,
      () => {
        by = how;
      },
      true,
    );
  }
  form.addEventListener('submit', () => {
    memory.write('sent', by);
  });
}

/** Takes the focus without a ring drawn for it, until a key is pressed or it moves on. */
function quiet(link: HTMLElement): void {
  link.setAttribute('data-quiet', '');
  const loud = () => {
    link.removeAttribute('data-quiet');
  };
  link.addEventListener('keydown', loud);
  link.addEventListener('blur', () => {
    // Not when it is the window that loses the focus.
    if (document.activeElement !== link) loud();
  });
}

/** A part chosen with the page scrolled shows from its start, below the tabs. */
function toStart(list: Element, panel: HTMLElement | undefined): void {
  const column = list.closest<HTMLElement>('.panel');
  if (column) column.scrollTop = 0;
  if (!panel) return;
  const over = list.getBoundingClientRect().bottom - panel.getBoundingClientRect().top;
  if (over > 0) window.scrollBy({ top: -over, behavior: 'instant' });
}
