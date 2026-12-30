/** What is worth a look before a series is published. None of it blocks, but `noPhotos`. */
import { legibility, type Paper } from './paper';
import type { Colour } from './colour';
import { openingPhotos } from './opening';
import { hasNeutralColours } from './own-look';
import { isLandscape, type Photo } from './photo';
import type { Layout } from './series';

export type PublishWarning =
  | 'noPhotos'
  | 'neutralColours'
  | 'coverNeedsLandscape'
  | 'pairNeedsTwo'
  | 'pairNeedsVerticals'
  | 'framedNeedsTwo'
  | 'singleShowsCover'
  | 'noVertical'
  | 'lowContrast'
  | 'lowContrastPhoto'
  | 'noAlt'
  | 'noCredits'
  | 'notOnHome';

export interface Candidate {
  readonly layout: Layout;
  readonly paper: Paper;
  readonly ink: Colour;
  readonly homePosition: number | null;
  readonly photos: readonly Photo[];
  readonly credits: readonly unknown[];
}

export function publishWarnings(series: Candidate): PublishWarning[] {
  const { layout, paper, ink, photos } = series;
  const found: PublishWarning[] = photos.length === 0 ? ['noPhotos'] : [];
  if (photos.length > 0) {
    // First, as it is what the whole page looks like.
    if (hasNeutralColours(series)) found.push('neutralColours');
    const layoutLacks = lacking(layout, photos);
    if (layoutLacks) found.push(layoutLacks);
    // One chosen for phones is what they show, whatever its shape.
    if (photos.every(isLandscape) && !photos.some(({ onPhone }) => onPhone)) {
      found.push('noVertical');
    }
  }
  if (legibility(ink, paper).warning) found.push('lowContrast');
  const ownColours = photos.filter((photo) => photo.paper !== null || photo.ink !== null);
  if (ownColours.some((photo) => legibility(photo.ink ?? ink, photo.paper ?? paper).warning)) {
    found.push('lowContrastPhoto');
  }
  if (photos.some(({ alt }) => !alt.es.trim() || !alt.en.trim())) found.push('noAlt');
  if (series.credits.length === 0) found.push('noCredits');
  if (series.homePosition === null) found.push('notOnHome');
  return found;
}

/** What the layout asks for that the opening photos do not give. */
function lacking(layout: Layout, photos: readonly Photo[]): PublishWarning | null {
  const opening = openingPhotos(layout, photos);
  const landscape = opening.slice(0, layout === 'pair' ? 2 : 1).some(isLandscape);
  switch (layout) {
    case 'cover':
      return landscape ? null : 'coverNeedsLandscape';
    case 'single':
      return landscape ? 'singleShowsCover' : null;
    case 'pair':
      // With no two verticals to open with, the first photo stands alone.
      if (landscape && photos.length > 1) return 'pairNeedsVerticals';
      return opening.length < 2 ? 'pairNeedsTwo' : null;
    case 'framed':
      return opening.length < 2 ? 'framedNeedsTwo' : null;
  }
}
