/**
 * The contact sheet: a tap says which photos open the series, or which one phones open it with,
 * the marks follow at once, and the buttons of the keyboard move a photo on the page. All of it
 * is unsaved until Save.
 */
import { WORDS } from '../../admin/words';
import { changed, number } from './dom';
import { layoutChosen, layoutStored, sheetPhotos, tappedOf } from './sheet-page';
import { phoneChoice } from './phone-choice';
import { afterTap, openingNow } from './sheet-state';

export function contactSheet(): void {
  const form = document.querySelector<HTMLFormElement>('[data-editor-form]');
  const list = form?.querySelector<HTMLElement>('#sheet');
  const order = form?.querySelector<HTMLInputElement>('[data-opening-order]');
  if (!form || !list || !order) return;
  const told = form.querySelector<HTMLInputElement>('[data-taps-told]');
  if (told) told.value = '1';
  const phones = phoneChoice(form, list);

  const show = () => {
    const [layout, photos] = [layoutChosen(form), sheetPhotos(form)];
    const opening = openingNow(layout, photos, tappedOf(order.value), layoutStored(form));
    for (const item of list.querySelectorAll<HTMLElement>(':scope > li')) {
      const place = opening.indexOf(Number(item.dataset.item));
      const box = item.querySelector<HTMLInputElement>('[data-opens]');
      const mark = item.querySelector('[data-opens-mark]');
      if (box) box.checked = place >= 0;
      if (mark) mark.textContent = place < 0 ? '' : WORDS.photos.opensMark(place);
      const image = item.querySelector('img');
      if (image) image.style.objectPosition = image.dataset.focus ?? '';
    }
    phones.show();
  };

  form.addEventListener('change', (event) => {
    const box = event.target;
    if (box instanceof HTMLInputElement && box.hasAttribute('data-opens')) {
      const [layout, photos, tapped] = [layoutChosen(form), sheetPhotos(form), order.value];
      order.value = afterTap(layout, photos, tappedOf(tapped), Number(box.value)).join(',');
    }
    show();
  });
  list.addEventListener('click', (event) => {
    const button =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-move]')
        : undefined;
    const item = button?.closest('li');
    if (!button || !item) return;
    event.preventDefault();
    const earlier = button.dataset.move === 'earlier';
    const other = earlier ? item.previousElementSibling : item.nextElementSibling;
    if (!other) return;
    if (earlier) other.before(item);
    else other.after(item);
    button.focus();
    number(list);
    changed(item);
  });
  // The photos that join, and a look taken by itself, change what opens while none was tapped.
  for (const name of ['appended', 'refreshed', 'lookstored']) {
    document.addEventListener(name, show);
  }
  phones.listen(show);
  show();
}
