/**
 * A photo goes in step by step, each a request of its own, as a free Worker gives each one 10 ms
 * of CPU: the file, then each size, then the photo itself. Any step can be tried again, and
 * nothing is in a series until every file of it exists.
 */
import type { PhotoRepository } from '../../data/photos';
import type { SeriesRepository } from '../../data/series';
import type { PhotoStore } from '../../media/photo-store';
import { MAXIMUM_BYTES } from '../../domain/jpeg';
import { createPhoto } from '../../domain/photo';
import { widthsFor } from '../../domain/sizes';
import type { Admin } from '../app';
import { readDeclared } from '../body';
import { contentType } from '../request';
import { WORDS } from '../words';

export interface UploadServices {
  readonly series: Pick<SeriesRepository, 'findById'>;
  readonly photos: Pick<PhotoRepository, 'add' | 'findByKey'>;
  readonly store: Pick<PhotoStore, 'receive' | 'makeSize' | 'inspect' | 'delete'>;
}

const KEY = ':key{[0-9a-zA-Z_-]{1,200}}';

export function addUploads(admin: Admin, { series, photos, store }: UploadServices): void {
  const words = WORDS.upload;

  admin.post('/admin/series/:id{[0-9]+}/photos', async (c) => {
    if (contentType(c) !== 'image/jpeg') return c.json({ error: words.notJpegType }, 415);
    if (!(await series.findById(Number(c.req.param('id'))))) {
      return c.json({ error: words.noSeries }, 404);
    }
    const bytes = await readDeclared(c.req.raw, MAXIMUM_BYTES);
    if (bytes === 'unsized') return c.json({ error: words.noLength }, 411);
    if (bytes === 'tooLarge') return c.json({ error: words.tooLarge }, 413);

    const received = await store.receive(bytes);
    if (!received.ok) return c.json({ error: received.error }, 422);
    return c.json({ ...received.value, widths: widthsFor(received.value.width) }, 201);
  });

  admin.post(`/admin/photos/${KEY}/sizes/:width{[0-9]+}`, async (c) => {
    const key = c.req.param('key');
    const made = await store.makeSize(key, Number(c.req.param('width')));
    if (made.ok) return c.json({ ok: true });
    // Without its master the upload is gone, and has to start again from the file.
    return c.json({ error: made.error }, (await store.inspect(key)) ? 422 : 404);
  });

  admin.post(`/admin/series/:id{[0-9]+}/photos/${KEY}`, async (c) => {
    const id = Number(c.req.param('id'));
    const key = c.req.param('key');
    if (!(await series.findById(id))) return c.json({ error: words.noSeries }, 404);

    const attached = await photos.findByKey(key);
    if (attached) {
      return attached.seriesId === id
        ? c.json({ id: attached.id })
        : c.json({ error: words.elsewhere }, 409);
    }
    const stored = await store.inspect(key);
    if (!stored) return c.json({ error: words.noPhoto }, 404);
    const { width, height, missing } = stored;
    if (missing.length > 0) return c.json({ error: words.unfinished, missing }, 409);

    const photo = createPhoto({ storageKey: key, width, height, alt: { es: '', en: '' } });
    if (!photo.ok) return c.json({ error: photo.error }, 422);
    const added = await photos.add(id, photo.value);
    return added.ok ? c.json({ id: added.value }, 201) : c.json({ error: added.error }, 409);
  });

  admin.post(`/admin/photos/${KEY}/discard`, async (c) => {
    const key = c.req.param('key');
    if (await photos.findByKey(key)) return c.json({ error: words.elsewhere }, 409);
    await store.delete(key);
    return c.json({ ok: true });
  });
}
