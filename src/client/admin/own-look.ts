/**
 * A series takes its look by itself from its first photos, once a batch of uploads ends. The
 * page says which series wants one, and a look being chosen by hand is left alone.
 */
import { WORDS } from '../../admin/words';
import { paperToCss } from '../../domain/paper';
import { pixelsOf, showLook } from './look';
import { refresh } from './refresh';
import { takeLook, type Taken } from './take-look';
import type { Forms } from './unsaved';

export function ownLook(forms: Forms): { afterUpload: () => Promise<void> } {
  const section = document.querySelector<HTMLElement>('[data-own-look]');
  const form = section?.querySelector<HTMLFormElement>('[data-look]');
  const said = section?.querySelector('[data-own-look-said]');
  const address = section?.dataset.ownLook;

  return {
    async afterUpload() {
      if (!section || !form || !said || !address) return;
      // Only the first batch: from then on the series had photos.
      delete section.dataset.ownLook;
      if (forms.unsaved(form)) return;
      const taken = await takeFrom(openingPhoto(), `${address}/auto`);
      if (!taken) {
        said.textContent = WORDS.ownLook.failed;
        return;
      }
      apply(forms, form, taken);
      said.textContent = WORDS.ownLook.taken;
      await refresh();
    },
  };
}

/** The first photo of the sheet, which a new series opens with, at its smallest. */
const openingPhoto = () => document.querySelector('#sheet img')?.getAttribute('src') ?? '';

const takeFrom = (photo: string, address: string) =>
  takeLook({
    read: () => pixelsOf(photo),
    send: (to, init) => fetch(to, init),
    address,
  });

/** Shows a saved look in the form and at the head of the page. */
function apply(forms: Forms, form: HTMLFormElement, taken: Taken): void {
  // What was typed meanwhile is the owner's, and still to be saved.
  if (forms.unsaved(form)) return;
  showLook(form, taken);
  forms.saved(form);
  const head = document.querySelector<HTMLElement>('[data-head]');
  head?.style.setProperty('background', paperToCss(taken.paper));
  head?.style.setProperty('color', taken.ink);
}
