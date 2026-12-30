/**
 * The preview of what is chosen and not saved. The server draws it: the form is posted into a new
 * frame behind the one in sight, which takes its place once it has loaded. A new frame's first
 * page does not fill the history, the latest choice wins, and a failure keeps the last good one.
 */
import { WORDS } from '../../admin/words';
import { element, fieldsOf } from './dom';
import { memoryOf } from './memory';
import { REMEMBERED, TURNED, type Device } from './phone-choice';

/** How long to wait while something is being typed or dragged, and after a choice made. */
const WHILE_TYPING = 400;
const AFTER_A_CHOICE = 50;
/** A frame that has not loaded by now has failed. */
const TOO_LONG = 20_000;

type PageShown = 'home' | 'series';
type Screen = 'laptop' | 'phone';

const typedIn = (target: EventTarget | null) =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement &&
    ['text', 'number', 'color', 'url', 'search'].includes(target.type));

export function livePreview(): void {
  const form = document.querySelector<HTMLFormElement>('[data-editor-form]');
  const pane = document.querySelector<HTMLElement>('[data-preview]');
  const switches = pane?.querySelector<HTMLElement>('[data-preview-switches]');
  const said = pane?.querySelector<HTMLElement>('[data-preview-said]');
  if (!form || !pane || !switches || !said) return;
  const memory = memoryOf(form);
  const narrow = window.matchMedia('(width < 1024px)');
  let page: PageShown = memory.read('page') === 'series' ? 'series' : 'home';
  // A switch of the sheet that is remembered brings the preview to what it says. The sheet has
  // forgotten it by now where there is nothing to choose.
  const turned = { phone: 'phone', computer: 'laptop' }[memory.read(REMEMBERED) ?? ''];
  let screen: Screen = (turned ?? memory.read('screen')) === 'phone' ? 'phone' : 'laptop';
  /** What the frame in sight, or the one on its way, was drawn from. */
  let drawn = '';
  let coming: HTMLIFrameElement | null = null;
  let frames = 0;
  let timer = 0;
  let waiting = 0;

  const stage = () => pane.querySelector<HTMLElement>('[data-preview-stage]');
  const keyOf = () => `${page} ${fieldsOf(form).toString()}`;
  const asLoaded = keyOf().slice(page.length);

  /** The switches, the size of the screen and what can be done with it, as chosen. */
  const dress = () => {
    const shown = stage();
    switches.hidden = !shown;
    for (const button of switches.querySelectorAll<HTMLElement>('button')) {
      const { previewPage, previewScreen } = button.dataset;
      button.setAttribute(
        'aria-pressed',
        String((previewPage ?? previewScreen) === (previewPage ? page : screen)),
      );
    }
    for (const link of pane.querySelectorAll<HTMLElement>('[data-page]')) {
      link.hidden = link.dataset.page !== page;
    }
    if (!shown) return;
    shown.dataset.page = page;
    // A narrow window shows what a phone would.
    shown.dataset.screen = narrow.matches ? 'phone' : screen;
    const box = shown.querySelector<HTMLElement>('.screen');
    if (box && page === 'series') {
      box.tabIndex = 0;
      box.setAttribute('role', 'region');
      box.setAttribute('aria-label', WORDS.publishing.seriesPreview);
    } else {
      for (const name of ['tabindex', 'role', 'aria-label']) box?.removeAttribute(name);
    }
    document.dispatchEvent(new Event('refit'));
  };

  const fail = () => {
    coming?.remove();
    coming = null;
    drawn = '';
    said.textContent = WORDS.publishing.previewFailed;
  };

  const arrived = (frame: HTMLIFrameElement, showing: PageShown) => {
    if (frame !== coming) return;
    let inside: Document | null = null;
    try {
      // The first load of a new frame is of nothing, before the form arrives in it.
      if (frame.contentWindow?.location.href === 'about:blank') return;
      inside = frame.contentDocument;
    } catch {
      // A page of another origin, such as one that asks to sign in.
    }
    window.clearTimeout(waiting);
    // Asked for by selector, as a page still arriving has no body yet.
    if (!inside?.querySelector(`body.${showing} main`)) {
      fail();
      return;
    }
    const old = frame.parentElement?.querySelector<HTMLIFrameElement>('iframe:not(.coming)');
    const before = old?.contentDocument?.querySelector(`body.${showing}`)
      ? (old.contentWindow?.scrollY ?? 0)
      : 0;
    frame.contentWindow?.scrollTo({ top: before, behavior: 'instant' });
    old?.remove();
    frame.classList.remove('coming');
    coming = null;
    said.textContent = '';
  };

  const draw = () => {
    const box = stage()?.querySelector('.screen');
    const address = page === 'home' ? pane.dataset.draftHome : pane.dataset.draftSeries;
    const key = keyOf();
    if (!box || !address || key === drawn) return;
    drawn = key;
    coming?.remove();
    const frame = element('iframe');
    frame.name = `preview-${++frames}`;
    frame.className = 'coming';
    frame.title = box.querySelector('iframe')?.title ?? WORDS.publishing.preview;
    frame.tabIndex = -1;
    coming = frame;
    box.append(frame);
    const showing = page;
    frame.addEventListener('load', () => {
      arrived(frame, showing);
    });
    post(form, address, frame.name);
    window.clearTimeout(waiting);
    waiting = window.setTimeout(fail, TOO_LONG);
  };

  const soon = (delay: number) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(draw, delay);
  };
  form.addEventListener('input', (event) => {
    soon(typedIn(event.target) ? WHILE_TYPING : AFTER_A_CHOICE);
  });
  form.addEventListener('change', () => {
    soon(AFTER_A_CHOICE);
  });

  const choose = (shown: PageShown, on: Screen) => {
    [page, screen] = [shown, on];
    memory.write('page', page);
    memory.write('screen', screen);
    dress();
    soon(0);
  };
  switches.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('button') : null;
    const { previewPage, previewScreen } = button?.dataset ?? {};
    choose(
      (previewPage as PageShown | undefined) ?? page,
      (previewScreen as Screen | undefined) ?? screen,
    );
  });
  // Choosing for phones shows what they will: the home page on one. And back.
  document.addEventListener(TURNED, (event) => {
    const device = (event as CustomEvent<Device>).detail;
    if (device === 'phone') choose('home', 'phone');
    else choose(page, 'laptop');
  });
  scrollByKeys(pane);
  narrow.addEventListener('change', dress);

  /** The frame the server sent is of what is stored, and of the home page. */
  const start = () => {
    dress();
    coming = null;
    const stored = page === 'home' && keyOf().slice(page.length) === asLoaded;
    drawn = stored && !form.hasAttribute('data-unsaved') ? keyOf() : '';
    soon(0);
  };
  // An upload takes the preview anew, as stored.
  document.addEventListener('refreshed', start);
  start();
}

/** Sends the form as it is to `address`, to be shown in the frame of that name. */
function post(form: HTMLFormElement, address: string, target: string): void {
  const sent = element('form');
  sent.method = 'post';
  sent.action = address;
  sent.target = target;
  sent.hidden = true;
  for (const [name, value] of fieldsOf(form)) {
    const field = element('input');
    field.type = 'hidden';
    field.name = name;
    field.value = value;
    sent.append(field);
  }
  document.body.append(sent);
  sent.submit();
  sent.remove();
}

/** The keys that scroll a page, for the series page in its frame. */
function scrollByKeys(pane: HTMLElement): void {
  const steps: Record<string, (height: number) => number> = {
    ArrowDown: () => 80,
    ArrowUp: () => -80,
    PageDown: (height) => height * 0.9,
    PageUp: (height) => -height * 0.9,
    ' ': (height) => height * 0.9,
    Home: () => -Number.MAX_SAFE_INTEGER,
    End: () => Number.MAX_SAFE_INTEGER,
  };
  pane.addEventListener('keydown', (event) => {
    const step = steps[event.key];
    const box = event.target;
    if (!step || !(box instanceof HTMLElement) || !box.matches('.screen')) return;
    const inside = box.querySelector<HTMLIFrameElement>('iframe:not(.coming)')?.contentWindow;
    if (!inside) return;
    event.preventDefault();
    inside.scrollBy({ top: step(inside.innerHeight), behavior: 'instant' });
  });
}
