/**
 * Ready pairs of paper and ink from the photos of the series, those it opens with first, to choose
 * from, the one in use among them and marked. Which pairs, domain/ says; this reads the pixels and
 * shows them.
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

/** As many photos as are read, and as wide as their colours need them. */
const MOST_READ = 6;
const WIDE_ENOUGH = 200;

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
    const urlOf = (id: number) => photos.find((photo) => photo.id === id)?.url ?? [];
    const openings = opening.flatMap(urlOf);
    const others = photos
      .filter(({ id }) => !opening.includes(id))
      .slice(0, Math.max(0, MOST_READ - openings.length))
      .map(({ url }) => url);
    const key = `${openings.join()};${others.join()}`;
    if (key === from) return;
    from = key;
    const pixels = (url: string) => {
      const known = read.get(url) ?? pixelsOf(url, WIDE_ENOUGH);
      read.set(url, known);
      return known;
    };
    Promise.all([Promise.all(openings.map(pixels)), Promise.all(others.map(pixels))])
      // The page takes what was done with it meanwhile before the colours are weighed.
      .then(async (all) => {
        await new Promise((resume) => setTimeout(resume));
        return all;
      })
      .then(
        ([first, rest]) => {
          // A later choice of photos is not undone by an earlier one that was slow.
          if (key !== from) return;
          suggested = suggestPairs(first, rest);
          draw();
        },
        () => {
          for (const url of [...openings, ...others]) read.delete(url);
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
