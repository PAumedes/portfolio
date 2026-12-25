/**
 * The focus point, set by tapping the photo or dragging its mark, and shown as the crops of a
 * phone and of a tile. The two range inputs stay what is saved, and the way of a keyboard.
 */
import { WORDS } from '../../admin/words';
import { element } from './dom';
import { focusAt } from './focus-point';

export function focusPicker(): void {
  const frame = document.querySelector('[data-focus]');
  const photo = frame?.querySelector('img');
  const across = document.querySelector<HTMLInputElement>('input[name="focus_x"]');
  const down = document.querySelector<HTMLInputElement>('input[name="focus_y"]');
  if (!frame || !photo || !across || !down) return;

  const picker = element('div');
  picker.className = 'picker';
  const mark = element('span');
  mark.className = 'mark-point';
  mark.setAttribute('aria-hidden', 'true');
  photo.draggable = false;
  picker.append(photo, mark);

  const words = WORDS.crops;
  const tile = photo.width > photo.height ? 'across' : 'upright';
  const crops = [crop(words.phone, 'phone', photo), crop(words.tile, tile, photo)];
  const row = element('div');
  row.className = 'crops';
  row.append(...crops.map(({ figure }) => figure));
  frame.append(picker, row);

  const show = () => {
    mark.style.left = `${across.value}%`;
    mark.style.top = `${down.value}%`;
    for (const { image } of crops) image.style.objectPosition = `${across.value}% ${down.value}%`;
  };
  const choose = (event: MouseEvent) => {
    const focus = focusAt({ x: event.clientX, y: event.clientY }, photo.getBoundingClientRect());
    across.value = String(focus.x);
    down.value = String(focus.y);
    show();
  };

  // A tap of any kind, which a finger that scrolls does not make.
  picker.addEventListener('click', choose);
  // A mouse drags from anywhere on the photo; a finger by the mark, so that it can scroll.
  picker.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' && event.target !== mark) return;
    event.preventDefault();
    picker.setPointerCapture(event.pointerId);
  });
  picker.addEventListener('pointermove', (event) => {
    if (picker.hasPointerCapture(event.pointerId)) choose(event);
  });
  for (const input of [across, down]) input.addEventListener('input', show);
  show();
}

function crop(name: string, shape: string, photo: HTMLImageElement) {
  const figure = element('figure');
  figure.className = shape;
  const image = element('img');
  image.src = photo.currentSrc || photo.src;
  image.alt = '';
  figure.append(image, element('figcaption', name));
  return { figure, image };
}
