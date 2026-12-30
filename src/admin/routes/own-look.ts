/**
 * The colours the script reads from a photo, saved by themselves when a series gets its first
 * photos. The server cannot read pixels, so the browser sends what it found; what may be
 * replaced, and the layout, are decided here.
 */
import type { StoredSeries } from '../../data/rows';
import type { SeriesRepository } from '../../data/series';
import { parseColour, type Colour } from '../../domain/colour';
import { markShown } from '../../domain/mark';
import { layoutFor, NEUTRAL, NEW_LAYOUT, type Look } from '../../domain/own-look';
import type { Paper } from '../../domain/paper';
import { DEFAULT_FEATHER } from '../../domain/series';
import type { Admin } from '../app';
import { readPaper } from '../paper-fields';
import { formOf } from '../request';
import type { AdminContext } from '../view';
import { WORDS } from '../words';

export interface OwnLookServices {
  readonly series: Pick<SeriesRepository, 'findById' | 'updateIf'>;
}

interface Taken {
  readonly paper: Paper;
  readonly ink: Colour;
}

/** The colours sent, or what is wrong with them. */
function coloursOf(values: URLSearchParams): Taken | { readonly error: string } {
  const paper = readPaper(values);
  if (!paper.ok) return { error: paper.error };
  const ink = parseColour(values.get('ink') ?? '');
  return ink.ok ? { paper: paper.value, ink: ink.value } : { error: WORDS.errors.colour };
}

export function addOwnLook(admin: Admin, { series }: OwnLookServices): void {
  /** Nothing was saved: says what is stored, for the page to show. */
  const stays = async (c: AdminContext, before: StoredSeries, mark: string) => {
    const found = await series.findById(before.id);
    if (!found) return c.notFound();
    const { paper, ink, layout, feather } = found;
    const look: Look = { paper, ink, layout, feather };
    const shown = markShown(mark, before, found);
    return c.json({ error: WORDS.errors.lookChosen, look, mark: shown }, 409);
  };

  // It writes only while the look to be replaced is still the one stored.
  admin.post('/admin/series/:id{[0-9]+}/look/auto', async (c) => {
    const values = await formOf(c);
    const found = await series.findById(Number(c.req.param('id')));
    if (!found) return c.notFound();
    const taken = coloursOf(values);
    if ('error' in taken) return c.json(taken, 422);
    const mark = values.get('mark') ?? '';
    if (found.photos.length === 0) return stays(c, found, mark);
    const layout = layoutFor(found.photos, values.has('busy'));
    const untouched = { ...NEUTRAL, layout: NEW_LAYOUT, feather: DEFAULT_FEATHER };
    const written = await series.updateIf(found.id, untouched, { ...taken, layout });
    if (!written) return stays(c, found, mark);
    return c.json({ layout, mark: markShown(mark, found, { ...found, ...taken, layout }) });
  });
}
