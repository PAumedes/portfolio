/**
 * What phones open a series with, where its first photo is a horizontal one: a switch says
 * whether taps on the sheet choose that, the photo is marked, and the boxes the form sends follow
 * the taps.
 */
import { isLandscape } from '../../domain/photo';
import { changed } from './dom';
import { WORDS } from '../../admin/words';
import { memoryOf } from './memory';
import { layoutChosen, layoutStored, sheetPhotos, tappedOf } from './sheet-page';
import { afterPhoneTap, phoneNow } from './sheet-state';

export type Device = 'computer' | 'phone';

/** Under this the switch is remembered, with the page and screen of the preview. */
export const REMEMBERED = 'opensOn';

/** Said on the page when taps are turned to one of them, which the preview follows. */
export const TURNED = 'opensonturned';

export function phoneChoice(form: HTMLFormElement, list: HTMLElement) {
  const block = form.querySelector<HTMLElement>('[data-phone-choice]');
  const switches = block?.querySelector<HTMLElement>('[data-opens-on]');
  const memory = memoryOf(form);
  let taps: Device = memory.read(REMEMBERED) === 'phone' ? 'phone' : 'computer';

  /** The box that leaves phones to the first vertical one has no value; the others, a photo. */
  const boxes = () => [...form.querySelectorAll<HTMLInputElement>('input[name="onPhone"]')];
  const chosen = () => {
    const value = boxes().find((box) => box.checked)?.value;
    return value ? Number(value) : undefined;
  };

  /**
   * How theirs is cropped, where it was chosen and is horizontal; else why they show another
   * one, or what they do with no vertical to show.
   */
  const showLine = (id: number | undefined) => {
    const crop = block?.querySelector<HTMLElement>('[data-phone-crop]');
    const link = crop?.querySelector('a');
    if (!crop || !link) return;
    const photos = sheetPhotos(form);
    const photo = photos.find((one) => one.id === id);
    const cropped = photo !== undefined && photo.id === chosen() && isLandscape(photo);
    const line = cropped ? 'crop' : photos.every(isLandscape) ? 'none' : 'why';
    for (const name of ['why', 'none', 'crop']) {
      const shown = block?.querySelector<HTMLElement>(`[data-phone-${name}]`);
      if (shown) shown.hidden = name !== line;
    }
    if (photo) link.href = `/admin/photos/${photo.id}`;
  };

  /** With the switch in sight it says what a tap does, and the hint over it says so no more. */
  const showHints = (switching: boolean) => {
    const panel = block?.parentElement;
    const tap = panel?.querySelector<HTMLElement>('[data-tap-hint]');
    const drag = panel?.querySelector<HTMLElement>('[data-with-switch]');
    if (tap) tap.hidden = switching;
    if (drag) drag.hidden = !switching;
  };

  const showItem = (item: HTMLElement, phones: number | undefined) => {
    const id = Number(item.dataset.item);
    const mark = item.querySelector('[data-phone-mark]');
    if (mark) mark.textContent = id === phones ? WORDS.photos.phone : '';
    const button = item.querySelector<HTMLButtonElement>('[data-choose-phone]');
    if (!button || !mark) return;
    const pressed = chosen() === id;
    const about = [item.querySelector('[data-number]')?.parentElement?.id, mark.id];
    button.hidden = taps !== 'phone';
    button.setAttribute('aria-pressed', String(pressed));
    button.setAttribute(
      'aria-describedby',
      [...about, pressed ? 'phone-again' : ''].join(' ').trim(),
    );
  };

  const show = () => {
    const tapped = tappedOf(
      form.querySelector<HTMLInputElement>('[data-opening-order]')?.value ?? '',
    );
    const phones = phoneNow(layoutChosen(form), sheetPhotos(form), tapped, layoutStored(form));
    // With nothing to choose, a tap says what opens the series, as anywhere else.
    if (phones === undefined) {
      taps = 'computer';
      memory.write(REMEMBERED, '');
    }
    if (block) block.hidden = phones === undefined;
    if (switches) switches.hidden = false;
    for (const button of switches?.querySelectorAll<HTMLElement>('button') ?? []) {
      button.setAttribute('aria-pressed', String(button.dataset.device === taps));
    }
    list.dataset.choosing = taps;
    showHints(phones !== undefined);
    showLine(phones);
    for (const item of list.querySelectorAll<HTMLElement>(':scope > li')) showItem(item, phones);
  };

  const listen = (all: () => void) => {
    switches?.addEventListener('click', (event) => {
      const button = event.target instanceof Element ? event.target.closest('button') : null;
      const device = button?.dataset.device as Device | undefined;
      if (!device) return;
      taps = device;
      memory.write(REMEMBERED, device);
      all();
      document.dispatchEvent(new CustomEvent(TURNED, { detail: device }));
    });
    list.addEventListener('click', (event) => {
      // The click that ends a drag chooses nothing.
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      const item = event.target.closest('[data-choose-phone]')?.closest('li');
      if (!item) return;
      const next = afterPhoneTap(chosen(), Number(item.dataset.item));
      const box = boxes().find((one) => one.value === String(next ?? ''));
      if (!box) return;
      box.checked = true;
      changed(box);
    });
  };

  return { show, listen };
}
