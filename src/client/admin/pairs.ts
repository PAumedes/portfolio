/**
 * Ready pairs of paper and ink from the photos the series opens with, to choose from, the one in
 * use among them and marked. Which pairs, domain/ says; this reads the pixels and shows them.
 */
import { WORDS } from '../../admin/words';
import { parseColour } from '../../domain/colour';
import { paperToCss } from '../../domain/paper';
import { paperFromFields } from '../../domain/paper-fields';
import { suggestPairs, withCurrent, type ColourPair } from '../../domain/suggest-pairs';
import { element, fieldsOf } from './dom';
import { pixelsOf, showLook } from './look';
import { layoutChosen, markedPhotos } from './sheet-page';
import { openingNow } from './sheet-state';

export function colourPairs(): void {
  const form = document.querySelector<HTMLFormElement>('[data-editor-form]');
  const box = form?.querySelector<HTMLElement>('[data-pairs]');
  if (!form || !box) return;

  const row = element('div');
  row.className = 'pair-row';
  const read = new Map<string, Promise<ImageData>>();
  let suggested: readonly ColourPair[] = [];
  let stored = chosenIn(form);
  let from = '';
  let drawn = '';

  const draw = () => {
    const look = chosenIn(form);
    if (!stored || !look) return;
    // What is stored stays on offer, to go back to.
    const offered = withCurrent(suggested, stored).pairs;
    const { pairs, current } = withCurrent(offered, look);
    const key = JSON.stringify(pairs);
    if (key !== drawn) {
      drawn = key;
      const focused = [...row.children].indexOf(document.activeElement as Element);
      row.replaceChildren(...pairs.map((pair) => buttonOf(pair, form)));
      (row.children[focused] as HTMLElement | undefined)?.focus();
    }
    for (const [at, button] of [...row.children].entries()) {
      button.setAttribute('aria-pressed', String(at === current));
    }
  };

  /** Reads the photos again when the series would open with others. */
  const suggest = () => {
    const photos = markedPhotos(form);
    const opening = openingNow(layoutChosen(form), photos, []);
    const urls = opening.flatMap((id) => photos.find((photo) => photo.id === id)?.url ?? []);
    if (urls.join() === from) return;
    from = urls.join();
    const pixels = urls.map((url) => {
      const known = read.get(url) ?? pixelsOf(url);
      read.set(url, known);
      return known;
    });
    Promise.all(pixels).then(
      (all) => {
        // A later choice of photos is not undone by an earlier one that was slow.
        if (urls.join() !== from) return;
        suggested = suggestPairs(all);
        draw();
      },
      () => {
        for (const url of urls) read.delete(url);
        from = '';
      },
    );
  };

  const show = () => {
    draw();
    suggest();
  };
  box.querySelector('[data-current-pair]')?.remove();
  box.append(row);
  form.addEventListener('input', show);
  form.addEventListener('change', show);
  for (const name of ['appended', 'refreshed']) document.addEventListener(name, show);
  document.addEventListener('lookstored', () => {
    stored = chosenIn(form);
    show();
  });
  show();
}

/** The paper and ink the form holds; null while one cannot be read. */
function chosenIn(form: HTMLFormElement): ColourPair | null {
  const values = fieldsOf(form);
  const paper = paperFromFields(values);
  const ink = parseColour(values.get('ink') ?? '');
  return paper.ok && ink.ok ? { paper: paper.value, ink: ink.value } : null;
}

function buttonOf(pair: ColourPair, form: HTMLFormElement): HTMLButtonElement {
  const button = element('button', WORDS.look.specimen);
  button.type = 'button';
  button.className = 'pair';
  button.style.background = paperToCss(pair.paper);
  button.style.color = pair.ink;
  const papers = pair.paper.stops.map(({ colour }) => colour).join(' to ');
  button.setAttribute('aria-label', WORDS.look.pair(papers, pair.ink));
  button.addEventListener('click', () => {
    showLook(form, pair);
  });
  return button;
}
