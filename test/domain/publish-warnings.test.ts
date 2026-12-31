import { describe, expect, it } from 'vitest';
import { flatPaper } from '../../src/domain/paper';
import { publishWarnings, type Candidate } from '../../src/domain/publish-warnings';
import { colour, photo } from '../support/builders';

const tall = (name: string, overrides = {}) => photo(name, { width: 2, height: 3, ...overrides });
const wide = (name: string) => photo(name, { width: 3, height: 2 });

const ready: Candidate = {
  layout: 'single',
  paper: flatPaper(colour('#fde9fb')),
  ink: colour('#14110f'),
  homePosition: 0,
  photos: [tall('a')],
  credits: [{}],
};

const warnings = (changes: Partial<Candidate>) => publishWarnings({ ...ready, ...changes });

describe('publishWarnings', () => {
  it('has nothing to say of a series that is ready', () => {
    expect(warnings({})).toEqual([]);
  });

  it('says there are no photos, and nothing of what they lack', () => {
    expect(warnings({ photos: [] })).toEqual(['noPhotos']);
  });

  it.each([
    ['cover', [tall('a')], 'coverNeedsLandscape'],
    ['pair', [tall('a')], 'pairNeedsTwo'],
    ['pair', [wide('a'), wide('b')], 'pairNeedsVerticals'],
    ['framed', [tall('a')], 'framedNeedsTwo'],
    ['single', [wide('a'), tall('b')], 'singleShowsCover'],
  ] as const)('says what a %s lacks', (layout, photos, warning) => {
    expect(warnings({ layout, photos })).toContain(warning);
  });

  it('says that phones will show a landscape when there is no vertical', () => {
    expect(warnings({ layout: 'cover', photos: [wide('a')] })).toEqual(['noVertical']);
  });

  it('says no more of it once a photo is chosen for phones', () => {
    const chosen = { ...wide('a'), onPhone: true };

    expect(warnings({ layout: 'cover', photos: [chosen] })).toEqual([]);
  });

  it('says first of all that the colours are still those of a new series', () => {
    const fresh = { paper: flatPaper(colour('#ffffff')), credits: [] };

    expect(warnings(fresh)).toEqual(['neutralColours', 'noCredits']);
    expect(warnings({ ...fresh, ink: colour('#000000') })).toEqual(['noCredits']);
    expect(warnings({ ...fresh, photos: [] })).toEqual(['noPhotos', 'noCredits']);
  });

  it('says the ink is hard to read, on the series or on the paper of a photo', () => {
    expect(warnings({ ink: colour('#eeeeee') })).toEqual(['lowContrast']);

    const own = tall('a', { paper: flatPaper(colour('#000000')) });

    expect(warnings({ photos: [own] })).toEqual(['lowContrastPhoto']);
  });

  it('says a description is missing in either language', () => {
    expect(warnings({ photos: [tall('a', { alt: { es: 'Uno', en: ' ' } })] })).toEqual(['noAlt']);
  });

  it('says there are no credits, and that the home page does not show it', () => {
    const published = warnings({ credits: [], homePosition: null });

    expect(published).toEqual(['noCredits', 'notOnHome']);
  });

  it('says it of a draft too, whose box is then unticked', () => {
    expect(warnings({ homePosition: null })).toEqual(['notOnHome']);
  });
});
