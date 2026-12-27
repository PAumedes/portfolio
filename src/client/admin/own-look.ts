/**
 * A series takes its look by itself from its first photos, once a batch of uploads ends. The
 * page says which series wants one, and a look being chosen by hand is left alone. A series still
 * on white has a button that takes the colours when asked.
 */
import { WORDS } from '../../admin/words';
import { paperToCss } from '../../domain/paper';
import { pixelsOf, showLook } from './look';
import { refresh } from './refresh';
import { takeLook, type Taken } from './take-look';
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
      // What was typed meanwhile is the owner's, and still to be saved.
      if (!forms.unsaved(form)) apply(forms, form, taken);
      said.textContent = WORDS.ownLook.taken;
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
  apply(forms, form, { paper: taken.paper, ink: taken.ink });
  said.textContent = WORDS.ownLook.taken;
  await refresh();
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

const COLOUR_FIELDS = /^(direction|colour\d+|position\d+|use\d+|ink)$/;
const LOOK_FIELDS = /^(direction|colour\d+|position\d+|use\d+|ink|layout)$/;

/**
 * Shows a saved look in the form and at the head of the page. What was saved is nothing to lose;
 * what else was being chosen still is.
 */
function apply(
  forms: Forms,
  form: HTMLFormElement,
  look: Pick<Taken, 'paper' | 'ink'> & { layout?: Taken['layout'] },
): void {
  showLook(form, look);
  forms.saved(form, look.layout ? LOOK_FIELDS : COLOUR_FIELDS);
  const head = document.querySelector<HTMLElement>('[data-head]');
  head?.style.setProperty('background', paperToCss(look.paper));
  head?.style.setProperty('color', look.ink);
}
