/**
 * A series takes its look by itself from its first photos, once a batch of uploads ends. The
 * page says which series wants one, and a look being chosen by hand is left alone.
 */
import { WORDS } from '../../admin/words';
import { fieldsOf } from './dom';
import { pixelsOf, putBack, showLook } from './look';
import { refresh } from './refresh';
import { takeLook, type Chosen, type Taken } from './take-look';
import type { Forms } from './unsaved';

export function ownLook(forms: Forms): { afterUpload: () => Promise<void> } {
  const section = document.querySelector<HTMLElement>('[data-own-look]');
  const said = section?.querySelector('[data-own-look-said]');

  return {
    async afterUpload() {
      const address = section?.dataset.ownLook;
      const form = lookForm();
      if (!section || !said || !address || !form) return;
      // Only the first batch: from then on the series had photos.
      delete section.dataset.ownLook;
      if (PARTS.some((part) => forms.changed(form, part))) return;
      const taken = await takeFrom(openingPhoto(), `${address}/auto`, markField(form)?.value ?? '');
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

/** Shows what is stored, keeping the `touched` parts, and returns what to say of it. */
function show(
  forms: Forms,
  form: HTMLFormElement,
  result: Taken | Chosen,
  touched: readonly RegExp[],
): string {
  const chosen = 'chosen' in result;
  apply(forms, form, chosen ? result.chosen : result, touched);
  const mark = markField(form);
  if (mark) mark.value = result.mark;
  forms.saved(form, /^mark$/);
  return chosen ? WORDS.ownLook.chosen : WORDS.ownLook.taken;
}

const lookForm = () => document.querySelector<HTMLFormElement>('form[data-look]');

/** The photo the series opens with, at its smallest; on a new series, the first of the sheet. */
function openingPhoto(): string {
  const opening = document.querySelector<HTMLOptionElement>('[data-from] option[selected]');
  return opening?.value ?? document.querySelector('#sheet img')?.getAttribute('src') ?? '';
}

const markField = (form: HTMLFormElement) =>
  form.querySelector<HTMLInputElement>('input[name="mark"]');

const takeFrom = (photo: string, address: string, mark: string) =>
  takeLook({
    read: () => pixelsOf(photo),
    send: (to, init) => fetch(to, init),
    address,
    mark,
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
  // From now on the series has a look, and what is chosen is chosen, white included.
  form.querySelector('[data-look-new]')?.remove();
  forms.saved(form, /^look_new$/);
  document.dispatchEvent(new Event('lookstored'));
}
