/**
 * The colours the script reads from a photo, saved: by themselves when a series gets its first
 * photos, and when the owner asks for them. The server cannot read pixels, so the browser sends
 * what it found; what may be replaced, and the layout, are decided here.
 */
import type { StoredSeries } from '../../data/rows';
import type { SeriesRepository } from '../../data/series';
import { parseColour, type Colour } from '../../domain/colour';
import { isUntouchedLook, layoutFor } from '../../domain/own-look';
import type { Paper } from '../../domain/paper';
import type { Admin } from '../app';
import { readPaper } from '../paper-fields';
import { formOf } from '../request';
import type { AdminContext } from '../view';
import { WORDS } from '../words';
import { writerOf } from './sections';

export interface OwnLookServices {
  readonly series: Pick<SeriesRepository, 'findById' | 'update'>;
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
  const write = writerOf(series);

  const add = (
    what: 'auto' | 'colours',
    save: (
      c: AdminContext,
      found: StoredSeries,
      taken: Taken,
      values: URLSearchParams,
    ) => Promise<Response>,
  ) => {
    admin.post(`/admin/series/:id{[0-9]+}/look/${what}`, async (c) => {
      const found = await series.findById(Number(c.req.param('id')));
      if (!found) return c.notFound();
      const values = await formOf(c);
      const taken = coloursOf(values);
      return 'error' in taken ? c.json(taken, 422) : save(c, found, taken, values);
    });
  };

  add('auto', async (c, found, taken, values) => {
    if (found.photos.length === 0 || !isUntouchedLook(found)) {
      return c.json({ error: WORDS.errors.lookChosen }, 409);
    }
    const layout = layoutFor(found.photos, values.has('busy'));
    const written = await write(found, { ...taken, layout });
    if (!written.ok) throw new Error(written.error);
    return c.json({ layout });
  });

  add('colours', async (c, found, taken) => {
    const written = await write(found, taken);
    if (!written.ok) throw new Error(written.error);
    return c.json({ layout: found.layout });
  });
}
