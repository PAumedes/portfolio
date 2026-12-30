/** What the other parts of the script read of the contact sheet. */
import type { Layout } from '../../domain/series';
import { openingNow, type SheetPhoto } from './sheet-state';

export interface Shown extends SheetPhoto {
  /** Its smallest size. */
  readonly url: string;
  /** The point that stays in sight when it is cropped, as CSS writes it. */
  readonly focus: string;
}

/** The photos of the sheet, in the order it has them now. */
export function sheetPhotos(form: HTMLFormElement): Shown[] {
  return [...form.querySelectorAll<HTMLElement>('#sheet > li')].map((item) => {
    const image = item.querySelector('img');
    const stored = item.dataset.home ?? '';
    return {
      id: Number(item.dataset.item),
      width: Number(image?.getAttribute('width')),
      height: Number(image?.getAttribute('height')),
      homePosition: stored === '' ? null : Number(stored),
      url: image?.getAttribute('src') ?? '',
      focus: image?.dataset.focus ?? '',
    };
  });
}

export const tappedOf = (value: string): number[] => value.split(',').filter(Boolean).map(Number);

export function layoutChosen(form: HTMLFormElement): Layout {
  return (form.querySelector<HTMLInputElement>('[name="layout"]:checked')?.value ??
    'single') as Layout;
}

/** The sheet with each photo marked as it opens the series now, tapped or by itself. */
export function markedPhotos(form: HTMLFormElement): Shown[] {
  const tapped = tappedOf(
    form.querySelector<HTMLInputElement>('[name="openingOrder"]')?.value ?? '',
  );
  const photos = sheetPhotos(form);
  if (tapped.length === 0) return photos;
  const opening = openingNow(layoutChosen(form), photos, tapped);
  return photos.map((photo) => {
    const place = opening.indexOf(photo.id);
    return { ...photo, homePosition: place < 0 ? null : place };
  });
}
