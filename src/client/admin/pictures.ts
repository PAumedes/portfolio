/**
 * The four layouts drawn with the photos the series would open with in each, on the paper chosen.
 * Without the script they are drawn as blocks, as the server sends them.
 */
import { openingPhotos } from '../../domain/opening';
import { paperToCss } from '../../domain/paper';
import { paperFromFields } from '../../domain/paper-fields';
import { isLandscape } from '../../domain/photo';
import type { Layout } from '../../domain/series';
import { element, fieldsOf } from './dom';
import { markedPhotos, type Shown } from './sheet-page';

/** The photos a picture of `layout` holds: two where it asks for two, if the series has them. */
function shotsOf(layout: Layout, photos: readonly Shown[]): Shown[] {
  const opening = openingPhotos(layout, photos);
  if (layout === 'cover') return opening.slice(0, 1);
  // A landscape would fill the screen: a vertical one shows what is meant.
  if (layout === 'single') {
    const upright = [...opening, ...photos].find((photo) => !isLandscape(photo));
    return upright ? [upright] : opening.slice(0, 1);
  }
  const others = photos.filter(
    (photo) => !opening.includes(photo) && (layout === 'framed' || !isLandscape(photo)),
  );
  return [...opening, ...others].slice(0, 2);
}

export function layoutPictures(): void {
  const form = document.querySelector<HTMLFormElement>('[data-editor-form]');
  if (!form) return;
  const drawn = new Map<Element, string>();

  const show = () => {
    const values = fieldsOf(form);
    const paper = paperFromFields(values);
    const photos = markedPhotos(form);
    if (photos.length === 0) return;
    const feather = Number(values.get('feather'));
    for (const picture of form.querySelectorAll<HTMLElement>('[data-layout-picture]')) {
      const layout = picture.dataset.layoutPicture as Layout;
      const shots = shotsOf(layout, photos);
      const urls = shots.map(({ url, focus }) => `${url} ${focus}`).join();
      const ground = paper.ok ? paperToCss(paper.value) : '';
      const key = `${urls} ${ground} ${feather}`;
      if (drawn.get(picture) === key) continue;
      drawn.set(picture, key);
      const stage = element('span');
      stage.className = 'stage';
      stage.dataset.layout = layout;
      stage.style.background = ground;
      stage.append(...shots.map((shot) => shotOf(shot, layout, feather)));
      picture.replaceChildren(stage);
    }
  };

  form.addEventListener('input', show);
  form.addEventListener('change', show);
  for (const name of ['appended', 'refreshed']) document.addEventListener(name, show);
  show();
}

function shotOf({ url, focus }: Shown, layout: Layout, feather: number): HTMLImageElement {
  const image = element('img');
  image.src = url;
  image.style.objectPosition = focus;
  image.alt = '';
  if (layout === 'single' && feather > 0) {
    image.style.maskImage = `linear-gradient(90deg, transparent, #000 ${feather}%, #000 ${100 - feather}%, transparent)`;
  }
  return image;
}
