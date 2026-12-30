/** What helps to choose colours: the contrast in words, and the hooks of the script's tools. */
import type { StoredPhoto } from '../data/rows';
import type { Colour } from '../domain/colour';
import { legibility, shownContrast, type Paper } from '../domain/paper';
import { widthsFor } from '../domain/sizes';
import { photoUrl } from './files';
import { WORDS } from './words';

/** The smallest size of a photo: enough to read its colours and to show it small. */
export const smallestOf = ({ storageKey, width }: StoredPhoto): string =>
  photoUrl(storageKey, Math.min(...widthsFor(width)));

export function Contrast({ ink, paper }: { ink: Colour; paper: Paper }) {
  const words = WORDS.look;
  const { worstContrast, warning } = legibility(ink, paper);
  const ratio = shownContrast(worstContrast);
  return (
    <p class={warning ? 'contrast warning' : 'contrast'} data-contrast>
      {(warning ? words.illegible : words.legible)(ratio)}
    </p>
  );
}

/** For the look of a series: in sight only when it is hard to read, and without figures. */
export function HardToRead({ ink, paper }: { ink: Colour; paper: Paper }) {
  return (
    <p
      class="contrast warning"
      data-contrast
      data-only-hard
      hidden={!legibility(ink, paper).warning}
    >
      {WORDS.look.hardToRead}
    </p>
  );
}

/** The figure of the contrast, for who chooses colours by hand. */
export function Ratio({ ink, paper }: { ink: Colour; paper: Paper }) {
  return (
    <p class="hint" data-ratio>
      {WORDS.look.ratio(shownContrast(legibility(ink, paper).worstContrast))}
    </p>
  );
}

/** Where the script offers colours from one of `photos`; hidden without it. */
export function Suggest(props: {
  id: string;
  photos: readonly { readonly url: string; readonly number: number }[];
  chosen: number;
}) {
  const { id, photos, chosen } = props;
  const words = WORDS.suggest;
  return (
    <div class="suggest" data-suggest hidden>
      <div class="field" hidden={photos.length === 1} data-refresh="from">
        <label for={id}>{words.from}</label>
        {/* Without a name, so that it is no part of what the form sends. */}
        <select id={id} data-from>
          {photos.map(({ url, number }) => (
            <option value={url} selected={number === chosen}>
              {`${WORDS.photos.photo} ${number}`}
            </option>
          ))}
        </select>
      </div>
      <button type="button">{words.button}</button>
      <div class="suggestions" data-suggestions aria-live="polite"></div>
    </div>
  );
}
