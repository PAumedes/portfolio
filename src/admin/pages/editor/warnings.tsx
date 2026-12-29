/** What is missing of a series, short and quiet, each line leading to the part that has it. */
import type { PublishWarning } from '../../../domain/publish-warnings';
import { WORDS } from '../../words';

/** The four parts of the editor, in order. */
export const PARTS = ['photos', 'look', 'credits', 'details'] as const;

export type Part = (typeof PARTS)[number];

const WHERE: Record<PublishWarning, Part> = {
  noPhotos: 'photos',
  neutralColours: 'look',
  coverNeedsLandscape: 'look',
  pairNeedsTwo: 'look',
  pairNeedsVerticals: 'look',
  framedNeedsTwo: 'look',
  singleShowsCover: 'look',
  noVertical: 'photos',
  lowContrast: 'look',
  lowContrastPhoto: 'photos',
  noAlt: 'photos',
  noCredits: 'credits',
  notOnHome: 'details',
};

const LOOK_FIELDS = /^(layout|paper|direction|colour\d+|position\d+|use\d+|ink|feather)$/;

/** The part that holds the field of an error. */
export function partOfField(field: string): Part {
  if (field.startsWith('credit:')) return 'credits';
  if (field === 'publish') return 'photos';
  return LOOK_FIELDS.test(field) ? 'look' : 'details';
}

/** More lines than this are folded to one, so as not to push the controls away. */
const MOST_IN_SIGHT = 2;

export function Warnings({ warnings }: { warnings: readonly PublishWarning[] }) {
  const words = WORDS.publishing;
  if (warnings.length === 0) return null;
  const list = (
    <ul class="warnings">
      {warnings.map((warning) => (
        <li>
          <a href={`#${WHERE[warning]}`} data-tab-link={WHERE[warning]}>
            {words.warning[warning]}
          </a>
        </li>
      ))}
    </ul>
  );
  return warnings.length > MOST_IN_SIGHT ? (
    <details class="missing" data-missing>
      <summary>{words.toLookAt(warnings.length)}</summary>
      {list}
    </details>
  ) : (
    <div class="missing" data-missing>
      <p class="visually-hidden">{words.warnings}</p>
      {list}
    </div>
  );
}
