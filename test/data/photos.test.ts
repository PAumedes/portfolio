import { beforeEach, describe, expect, it } from 'vitest';
import { photoRepository, type PhotoRepository } from '../../src/data/photos';
import { seriesRepository, type SeriesRepository } from '../../src/data/series';
import { photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { errorOf, valueOf } from '../support/result';

let allSeries: SeriesRepository;
let photos: PhotoRepository;
let id: number;

beforeEach(async () => {
  const db = await freshDatabase();
  allSeries = seriesRepository(db);
  photos = photoRepository(db);
  id = valueOf(await allSeries.create(series('Lilac', { published: true })));
});

const add = async (key: string) => valueOf(await photos.add(id, photo(key)));
const keys = async () =>
  (await allSeries.findPublishedBySlug('lilac'))?.photos.map(({ storageKey }) => storageKey);

describe('photo repository', () => {
  it('adds photos at the end', async () => {
    await add('photos/b');
    await add('photos/a');

    expect(await keys()).toEqual(['photos/b', 'photos/a']);
  });

  it('adds a photo at the end even after a reorder', async () => {
    const first = await add('photos/1');
    const second = await add('photos/2');
    valueOf(await photos.reorder(id, [second, first]));

    await add('photos/3');

    expect(await keys()).toEqual(['photos/2', 'photos/1', 'photos/3']);
  });

  it('leaves other photos alone when updating or deleting one', async () => {
    const first = await add('photos/1');
    await add('photos/2');
    const third = await add('photos/3');
    const second = async () => (await allSeries.findPublishedBySlug('lilac'))?.photos[1];
    const before = await second();

    valueOf(await photos.update(first, photo('photos/1', { alt: { es: 'Otro', en: 'Other' } })));
    valueOf(await photos.delete(third));

    expect(await second()).toEqual(before);
    expect(await keys()).toEqual(['photos/1', 'photos/2']);
  });

  it('refuses a photo for a series that does not exist', async () => {
    expect(errorOf(await photos.add(99, photo('photos/1')))).toContain('No series');
  });

  it('refuses a storage key that is in use', async () => {
    await add('photos/1');

    expect(errorOf(await photos.add(id, photo('photos/1')))).toContain('in use');
  });

  it('updates the details of a photo but never its file', async () => {
    const photoId = await add('photos/1');

    valueOf(
      await photos.update(photoId, photo('photos/other', { alt: { es: 'Nuevo', en: 'New' } })),
    );

    const found = await allSeries.findPublishedBySlug('lilac');
    expect(found?.photos[0]).toMatchObject({ storageKey: 'photos/1', alt: { en: 'New' } });
  });

  it('changes the focus and the home position', async () => {
    const photoId = await add('photos/1');

    valueOf(
      await photos.update(photoId, photo('photos/1', { focus: { x: 0, y: 25 }, homePosition: 3 })),
    );

    const found = await allSeries.findPublishedBySlug('lilac');
    expect(found?.photos[0]).toMatchObject({ focus: { x: 0, y: 25 }, homePosition: 3 });
  });

  it('refuses a home position that another photo of the series has', async () => {
    valueOf(await photos.add(id, photo('photos/1', { homePosition: 0 })));
    const second = await add('photos/2');
    const marked = photo('photos/3', { homePosition: 0 });

    expect(errorOf(await photos.add(id, marked))).toContain('home position');
    expect(errorOf(await photos.update(second, marked))).toContain('home position');
  });

  it('keeps which photo phones show, and an update of its details leaves that be', async () => {
    const photoId = valueOf(await photos.add(id, photo('photos/1', { onPhone: true })));

    valueOf(await photos.update(photoId, photo('photos/1', { focus: { x: 0, y: 25 } })));

    const found = await allSeries.findPublishedBySlug('lilac');
    expect(found?.photos[0]).toMatchObject({ onPhone: true, focus: { x: 0, y: 25 } });
  });

  it('deletes a photo and returns its storage key', async () => {
    const photoId = await add('photos/1');
    await add('photos/2');

    expect(valueOf(await photos.delete(photoId))).toBe('photos/1');
    expect(await keys()).toEqual(['photos/2']);
  });

  it('reports a photo that does not exist', async () => {
    expect(errorOf(await photos.update(99, photo('photos/1')))).toContain('No photo');
    expect(errorOf(await photos.delete(99))).toContain('No photo');
  });

  it('reorders the photos of one series', async () => {
    const first = await add('photos/1');
    const second = await add('photos/2');

    valueOf(await photos.reorder(id, [second, first]));

    expect(await keys()).toEqual(['photos/2', 'photos/1']);
  });

  it('cannot reorder a series that does not exist', async () => {
    expect(errorOf(await photos.reorder(999, []))).toContain('No series');
  });

  it('accepts the empty order of a series without photos', async () => {
    expect((await photos.reorder(id, [])).ok).toBe(true);
  });

  it('refuses an order that is not exactly the photos of the series', async () => {
    const first = await add('photos/1');
    await add('photos/2');

    expect(errorOf(await photos.reorder(id, [first]))).toContain('every');
  });
});

describe('publishedWidth', () => {
  it('is the width of a photo of a published series', async () => {
    await add('photos/shown');

    expect(await photos.publishedWidth('photos/shown')).toBe(2000);
  });

  it('is null for a draft and for a key nobody has', async () => {
    const draft = valueOf(await allSeries.create(series('Draft')));
    valueOf(await photos.add(draft, photo('photos/hidden')));

    expect(await photos.publishedWidth('photos/hidden')).toBeNull();
    expect(await photos.publishedWidth('photos/unknown')).toBeNull();
  });
});
