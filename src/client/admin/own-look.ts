/**
 * A series takes its look by itself from its first photos, once a batch of uploads ends. The
 * page says which series wants one, and a look being chosen by hand is left alone. A series still
 * on white has a button that takes the colours when asked.
 */
import { WORDS } from '../../admin/words';
import { paperToCss } from '../../domain/paper';
import { fieldsOf } from './dom';
import { pixelsOf, putBack, showLook } from './look';
import { refresh } from './refresh';
import { takeLook, type Chosen, type Taken } from './take-look';
import type { Forms } from './unsaved';

export function ownLook(forms: Forms): { afterUpload: () => Promise<void> } {
  takeWhenAsked(forms);
  const section = document.querySelector<HTMLElement>('[data-own-look]');
  const said = section?.querySelector('[data-own-look-said]');

  return {
    async afterUpload() {
      const address = section?.dataset.ownLook;
      const form = lookForm();
      if (!section || !said || !address || !form) return;
      // Only the first batch: from then on the series had photos.
      delete section.dataset.ownLook;
      if (forms.unsaved(form)) return;
      const taken = await takeFrom(openingPhoto(), `${address}/auto`);
      if (!taken) {
        said.textContent = WORDS.ownLook.failed;
        return;
      }
      // What was touched meanwhile is the owner's, and still to be saved.
      const touched = PARTS.filter((part) => forms.changed(form, part));
      said.textContent = show(forms, form, taken, touched);
      await refresh();
    },
  };
}

/** The buttons of the warning, which an upload takes anew: so the page listens for them. */
function takeWhenAsked(forms: Forms): void {
  const show = () => {
    for (const button of document.querySelectorAll<HTMLElement>('[data-take-colours]')) {
      button.hidden = false;
    }
  };
  show();
  document.addEventListener('refreshed', show);
  document.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-take-colours]');
    if (button) void take(forms, button);
  });
}

async function take(forms: Forms, button: HTMLButtonElement): Promise<void> {
  const said = document.querySelector('[data-colours-said]');
  const form = lookForm();
  if (!said || !form) return;
  button.disabled = true;
  said.textContent = WORDS.suggest.reading;
  const taken = await takeFrom(openingPhoto(), button.dataset.takeColours ?? '');
  button.disabled = false;
  if (!taken) {
    said.textContent = WORDS.ownLook.notTaken;
    return;
  }
  // The layout was not saved: the one chosen in the form stays.
  const colours = 'chosen' in taken ? taken : { paper: taken.paper, ink: taken.ink };
  // The colours were asked for, so those typed give way to them; not so to a look found stored.
  const touched = 'chosen' in taken ? PARTS.filter((part) => forms.changed(form, part)) : [];
  said.textContent = show(forms, form, colours, touched);
  await refresh();
}

/** Shows what is stored, keeping the `touched` parts, and returns what to say of it. */
function show(
  forms: Forms,
  form: HTMLFormElement,
  result: (Pick<Taken, 'paper' | 'ink'> & { layout?: Taken['layout'] }) | Chosen,
  touched: readonly RegExp[],
): string {
  const chosen = 'chosen' in result;
  apply(forms, form, chosen ? result.chosen : result, touched);
  return chosen ? WORDS.ownLook.chosen : WORDS.ownLook.taken;
}

const lookForm = () => document.querySelector<HTMLFormElement>('form[data-look]');

/** The photo the series opens with, at its smallest; on a new series, the first of the sheet. */
function openingPhoto(): string {
  const opening = document.querySelector<HTMLOptionElement>('[data-from] option[selected]');
  return opening?.value ?? document.querySelector('#sheet img')?.getAttribute('src') ?? '';
}

const takeFrom = (photo: string, address: string) =>
  takeLook({
    read: () => pixelsOf(photo),
    send: (to, init) => fetch(to, init),
    address,
  });

/** The choices of a look, each of them one or several fields. */
const PAPER = /^(direction|colour\d+|position\d+|use\d+)$/;
const PARTS = [PAPER, /^ink$/, /^layout$/, /^feather$/];

/**
 * Shows a stored look in the form and at the head of the page. What is stored is nothing to lose;
 * the `touched` parts stay as they were being chosen.
 */
function apply(
  forms: Forms,
  form: HTMLFormElement,
  look: Pick<Taken, 'paper' | 'ink'> & { layout?: Taken['layout']; feather?: number },
  touched: readonly RegExp[],
): void {
  const typed = fieldsOf(form);
  showLook(form, look);
  const shown = [PAPER, /^ink$/, ...(look.layout ? [/^layout$/] : [])];
  if (look.feather !== undefined) shown.push(/^feather$/);
  for (const part of shown) forms.saved(form, part);
  for (const part of touched) putBack(form, typed, part);
  const head = document.querySelector<HTMLElement>('[data-head]');
  head?.style.setProperty('background', paperToCss(look.paper));
  head?.style.setProperty('color', look.ink);
}
