/** The photos of a series that is being edited: their details, their order and their end. */
import type { PhotoRepository } from '../../data/photos';
import type { StoredPhoto, StoredSeries } from '../../data/rows';
import type { SeriesRepository } from '../../data/series';
import type { PhotoStore } from '../../media/photo-store';
import { parseColour } from '../../domain/colour';
import { createFocus } from '../../domain/focus';
import { MOST_CHARACTERS } from '../../domain/limits';
import { moved } from '../../domain/move';
import { placeInOpening } from '../../domain/opening';
import { createPhoto, type PhotoInput } from '../../domain/photo';
import { isComplete } from '../../domain/text';
import type { Admin } from '../app';
import { deleteFiles } from '../delete-files';
import { readPaper } from '../paper-fields';
import { Form, type Refused } from '../fields';
import { checkLengths } from '../lengths';
import { PhotoPage } from '../pages/photo';
import { formOf, stepOf } from '../request';
import { ordered, redirect, savedAt, show } from '../respond';
import type { AdminContext } from '../view';
import { WORDS } from '../words';
import { editorAnswers, type EditorServices } from './editor';

export interface PhotoServices extends EditorServices {
  readonly series: Pick<SeriesRepository, 'findById'>;
  readonly photos: Pick<PhotoRepository, 'findById' | 'update' | 'delete' | 'reorder'>;
  readonly store: Pick<PhotoStore, 'delete'>;
}

/** What a form of a photo says about it, or what is wrong with which fields. */
function photoChange(
  values: URLSearchParams,
): { changes: Partial<PhotoInput> } | { errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const text = (name: string) => values.get(name)?.trim() ?? '';

  const opening = values.get('opening') ?? '';
  if (!/^\d?$/.test(opening)) errors.opening = WORDS.errors.choice;
  const focus = createFocus(Number(text('focus_x') || 'x'), Number(text('focus_y') || 'x'));
  if (!focus.ok) errors.focus = WORDS.errors.focus;
  const title = { es: text('title_es'), en: text('title_en') };
  const titled = title.es !== '' || title.en !== '';
  if (titled && !isComplete(title)) {
    errors[title.es ? 'title_en' : 'title_es'] = WORDS.errors.bothTitles;
  }
  checkLengths(errors, MOST_CHARACTERS.title, { title_es: title.es, title_en: title.en });
  const alt = { es: text('alt_es'), en: text('alt_en') };
  checkLengths(errors, MOST_CHARACTERS.description, { alt_es: alt.es, alt_en: alt.en });
  const colours = values.has('own_colours') ? ownColours(values, errors) : NO_COLOURS;
  if (!focus.ok || !colours || Object.keys(errors).length > 0) return { errors };

  return {
    changes: {
      alt,
      focus: focus.value,
      startsDeveloped: values.has('developed'),
      title: titled ? title : null,
      homePosition: opening === '' ? null : Number(opening),
      ...colours,
    },
  };
}

const NO_COLOURS = { paper: null, ink: null };

function ownColours(values: URLSearchParams, errors: Record<string, string>) {
  const paper = readPaper(values);
  if (!paper.ok) errors[paper.field] = paper.error;
  const ink = parseColour(values.get('ink') ?? '');
  if (!ink.ok) errors.ink = WORDS.errors.colour;
  return paper.ok && ink.ok ? { paper: paper.value, ink: ink.value } : null;
}

export function addPhotoPages(admin: Admin, services: PhotoServices): void {
  const { series, photos, store } = services;
  const editor = editorAnswers(services);
  const path = '/admin/photos/:id{[0-9]+}';

  /** The photo named by the address with its series, or null. */
  const find = async (c: AdminContext) => {
    const found = await photos.findById(Number(c.req.param('id')));
    const theirs = found && (await series.findById(found.seriesId));
    return found && theirs ? { photo: found.photo, series: theirs } : null;
  };

  const at = (photo: StoredPhoto) => `/admin/photos/${photo.id}?saved=photo`;

  type Found = NonNullable<Awaited<ReturnType<typeof find>>>;

  const page = (c: AdminContext, { photo, series }: Found, refused: Refused | null) => {
    const saved = c.req.query('saved') === 'photo';
    return show(
      c,
      services.assets,
      series.title.en,
      (view) => (
        <PhotoPage
          view={view}
          series={series}
          photo={photo}
          form={new Form('photo', refused)}
          saved={saved}
        />
      ),
      refused ? 422 : 200,
    );
  };

  admin.get(path, async (c) => {
    const found = await find(c);
    return found ? page(c, found, null) : c.notFound();
  });

  admin.post(path, async (c) => {
    const found = await find(c);
    if (!found) return c.notFound();
    const values = await formOf(c);
    const change = photoChange(values);
    if ('errors' in change) return page(c, found, { values, errors: change.errors });
    const made = createPhoto({ ...found.photo, ...change.changes });
    if (!made.ok) throw new Error(made.error);
    const { id } = found.photo;
    const others = placeInOpening(found.series.photos, id, made.value.homePosition);
    const written = await photos.update(id, made.value, others);
    if (!written.ok) throw new Error(written.error);
    return redirect(c, at(found.photo));
  });

  /** Writes a new order, or says that it is of a list that has changed. */
  const reorder = async (c: AdminContext, found: StoredSeries, ids: number[], to: string) => {
    const done = await photos.reorder(found.id, ids);
    return ordered(c, done.ok, to, () => c.text(WORDS.errors.order, 422));
  };

  admin.post(`${path}/move`, async (c) => {
    const found = await find(c);
    if (!found) return c.notFound();
    const ids = found.series.photos.map(({ id }) => id);
    const order = moved(ids, found.photo.id, stepOf(await formOf(c)));
    return reorder(c, found.series, order, at(found.photo));
  });

  admin.post('/admin/series/:id{[0-9]+}/order', async (c) => {
    const found = await editor.find(c);
    if (!found) return c.notFound();
    const ids = (await formOf(c)).getAll('ids').map(Number);
    return reorder(c, found, ids, savedAt(`/admin/series/${found.id}`, 'photos'));
  });

  admin.post(`${path}/delete`, async (c) => {
    const found = await find(c);
    if (!found) return c.notFound();
    await formOf(c);
    const key = await photos.delete(found.photo.id);
    if (!key.ok) return c.notFound();
    await deleteFiles(store, [key.value]);
    const emptied = found.series.published && found.series.photos.length === 1;
    const what = emptied ? 'emptied' : 'photos';
    return redirect(c, savedAt(`/admin/series/${found.series.id}`, what, 'photos'));
  });
}
