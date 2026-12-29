/**
 * The colours of a form as they are chosen: what the contrast says, a small sample, and the
 * colours suggested from a photo. The rules are those of the server, from domain/.
 */
import { WORDS } from '../../admin/words';
import { parseColour, type Colour } from '../../domain/colour';
import { legibility, paperToCss, shownContrast, type Paper } from '../../domain/paper';
import { paperFromFields } from '../../domain/paper-fields';
import { suggestLook, type Suggestion } from '../../domain/suggest-look';
import { element, fieldsOf } from './dom';

export function liveLooks(): void {
  for (const paper of document.querySelectorAll('[data-paper]')) {
    const form = paper.closest('form');
    if (form) liveLook(form, paper);
  }
}

function liveLook(form: HTMLFormElement, fieldset: Element): void {
  // The fields of a photo hold its own colours in a part of the form.
  // In the editor, all of the look: its warning stands outside what folds the colours away.
  const part = fieldset.closest('[data-colours]') ?? fieldset.parentElement ?? form;
  const contrast = part.querySelector('[data-contrast]');
  const sample = part.querySelector<HTMLElement>('[data-sample]');

  const show = () => {
    const values = fieldsOf(form);
    const paper = paperFromFields(values);
    const ink = parseColour(values.get('ink') ?? '');
    if (!paper.ok || !ink.ok) return;
    // Nothing to suggest from until there is a photo.
    if (suggest) suggest.hidden = !suggest.querySelector('option');
    if (contrast) sayContrast(contrast, ink.value, paper.value);
    if (sample) paint(sample, ink.value, paper.value, values);
  };
  form.addEventListener('input', show);
  form.addEventListener('change', show);
  const suggest = part.querySelector<HTMLElement>('[data-suggest]');
  if (suggest) offerSuggestions(suggest, form, fieldset);
  if (sample) sample.hidden = false;
  show();
}

function sayContrast(line: Element, ink: Colour, paper: Paper): void {
  const { worstContrast, warning } = legibility(ink, paper);
  const words = warning ? WORDS.look.illegible : WORDS.look.legible;
  const text = words(shownContrast(worstContrast));
  // Said again only when it changes, so that a screen reader is not told it at every step.
  if (line.textContent !== text) line.textContent = text;
  line.classList.toggle('warning', warning);
}

function paint(sample: HTMLElement, ink: Colour, paper: Paper, values: URLSearchParams): void {
  sample.style.background = paperToCss(paper);
  sample.style.color = ink;
  const photo = sample.querySelector('img');
  if (!photo) return;
  const feather = Number(values.get('feather'));
  const fades = values.get('layout') === 'single' && feather > 0;
  photo.style.maskImage = fades
    ? `linear-gradient(90deg, transparent, #000 ${feather}%, #000 ${100 - feather}%, transparent)`
    : '';
}

function offerSuggestions(suggest: HTMLElement, form: HTMLFormElement, fieldset: Element): void {
  const button = suggest.querySelector('button');
  const results = suggest.querySelector('[data-suggestions]');
  if (!button || !results) return;

  button.addEventListener('click', () => {
    // Asked for each time: an upload replaces the list of photos.
    const from = suggest.querySelector<HTMLSelectElement>('[data-from]');
    if (!from) return;
    results.replaceChildren(element('p', WORDS.suggest.reading));
    pixelsOf(from.value).then(
      (pixels) => {
        results.replaceChildren(...swatches(suggestLook(pixels), form, fieldset));
      },
      () => {
        results.replaceChildren(element('p', WORDS.suggest.failed));
      },
    );
  });
}

export async function pixelsOf(url: string): Promise<ImageData> {
  const photo = new Image();
  photo.src = url;
  await photo.decode();
  const canvas = document.createElement('canvas');
  canvas.width = photo.naturalWidth;
  canvas.height = photo.naturalHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('No canvas');
  context.drawImage(photo, 0, 0);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function swatches(
  { paper, busy, inks }: Suggestion,
  form: HTMLFormElement,
  fieldset: Element,
): HTMLElement[] {
  const words = WORDS.suggest;
  const swatch = (name: string, ink: Colour | undefined, use: () => void) => {
    const button = element('button', name);
    button.type = 'button';
    button.style.background = paperToCss(paper);
    if (ink) button.style.color = ink;
    button.addEventListener('click', () => {
      use();
      form.dispatchEvent(new Event('input', { bubbles: true }));
    });
    return button;
  };

  const paperSwatch = swatch(words.paper, inks[0], () => {
    setPaper(fieldset, paper);
  });
  paperSwatch.className = 'paper-swatch';
  const inkSwatches = inks.map((ink) => {
    const button = swatch(words.specimen, ink, () => {
      const field = form.querySelector<HTMLInputElement>('input[name="ink"]');
      if (field) field.value = ink;
    });
    button.className = 'ink-swatch';
    button.setAttribute('aria-label', words.ink(ink));
    return button;
  });

  const row = element('div');
  row.className = 'swatches';
  row.append(paperSwatch, ...inkSwatches);
  const said = [busy && words.busy, inks.length === 0 && words.noInk, words.ready].filter(
    (text) => typeof text === 'string',
  );
  return [...said.map((text) => element('p', text)), row];
}

/** Fills the form of the look, and has what shows it look again. */
export function showLook(
  form: HTMLFormElement,
  { paper, ink, layout, feather }: { paper: Paper; ink: Colour; layout?: string; feather?: number },
): void {
  const fieldset = form.querySelector('[data-paper]');
  if (fieldset) setPaper(fieldset, paper);
  const field = form.querySelector<HTMLInputElement>('input[name="ink"]');
  if (field) field.value = ink;
  // Without a layout the one chosen stays.
  const radio =
    layout && form.querySelector<HTMLInputElement>(`input[name="layout"][value="${layout}"]`);
  if (radio) radio.checked = true;
  const width = form.querySelector<HTMLInputElement>('input[name="feather"]');
  if (width && feather !== undefined) width.value = String(feather);
  form.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Fills the fields of a paper, taking into use the colours it has and no other. */
function setPaper(fieldset: Element, { direction, stops }: Paper): void {
  const folded = fieldset.querySelector('details');
  const field = (name: string) => fieldset.querySelector<HTMLInputElement>(`[name="${name}"]`);
  const radio = fieldset.querySelector<HTMLInputElement>(`[value="${direction}"]`);
  if (radio) radio.checked = true;

  const rows = [...fieldset.querySelectorAll<HTMLElement>('[data-stop]')].toSorted(
    (a, b) => Number(a.dataset.stop) - Number(b.dataset.stop),
  );
  for (const [row, place] of rows.entries()) {
    const stop = stops[row];
    const use = field(`use${row}`);
    if (use) use.checked = stop !== undefined;
    if (!stop) continue;
    const colour = field(`colour${row}`);
    const position = field(`position${row}`);
    if (colour) colour.value = stop.colour;
    if (position) position.value = String(stop.position);
    if (folded?.contains(place)) folded.before(place);
  }
}

/** Puts back what the fields of these names held, as `values` has it. */
export function putBack(form: HTMLFormElement, values: URLSearchParams, names: RegExp): void {
  for (const field of form.querySelectorAll('input')) {
    if (!names.test(field.name)) continue;
    if (field.type === 'radio') field.checked = values.get(field.name) === field.value;
    else if (field.type === 'checkbox') field.checked = values.has(field.name);
    else field.value = values.get(field.name) ?? field.value;
  }
  form.dispatchEvent(new Event('input', { bubbles: true }));
}
