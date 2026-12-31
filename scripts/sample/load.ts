/** Replaces everything in a database and a bucket with a sample. Only ever local ones. */
import { peopleRepository } from '../../src/data/people';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import { settingsRepository } from '../../src/data/settings';
import { createPhoto } from '../../src/domain/photo';
import type { Result } from '../../src/domain/result';
import { widthsFor } from '../../src/domain/sizes';
import { photoStore, type PhotoStore } from '../../src/media/photo-store';
import type { Sample, SamplePhoto } from './manifest';

/**
 * Each photo goes in as it would from the admin: `image` gives the JPEG of a file, and the store
 * cleans it and makes its sizes. Returns what the store warned about.
 */
export async function load(
  db: D1Database,
  bindings: { bucket: R2Bucket; images: ImagesBinding },
  sample: Sample,
  image: (file: string) => Promise<Uint8Array>,
): Promise<string[]> {
  await clear(db, bindings.bucket);
  const people = peopleRepository(db);
  const ids = new Map<string, number>();
  for (const person of sample.people) ids.set(person.name, value(await people.create(person)));

  const allSeries = seriesRepository(db);
  const photos = photoRepository(db);
  const store = photoStore(bindings);
  const warnings: string[] = [];
  for (const one of sample.series) {
    const id = value(await allSeries.create(one.series));
    value(
      await allSeries.setCredits(
        id,
        one.credits.map(({ name, role }) => ({ personId: ids.get(name) ?? 0, role })),
      ),
    );
    for (const { file, details } of one.photos) {
      const stored = await upload(store, await image(file), details);
      warnings.push(...stored.warnings.map((warning) => `${file}: ${warning}`));
      value(await photos.add(id, value(createPhoto(stored.photo))));
    }
  }
  await settingsRepository(db).write(sample.settings);
  return warnings;
}

/** Makes the series at `slug` the first of the rack already loaded, as `openingWith` would. */
export async function openWith(db: D1Database, slug: string): Promise<void> {
  const series = seriesRepository(db);
  const rack = await series.listRack();
  const chosen = rack.find((one) => one.slug === slug);
  if (!chosen) throw new Error(`There is no series "${slug}" in the rack`);
  const rest = rack.filter((one) => one !== chosen);
  value(await series.setRack([chosen, ...rest].map(({ id }) => id)));
}

/** Stores a file and every size of it, under a new key, so no cache shows an earlier one. */
async function upload(store: PhotoStore, bytes: Uint8Array, details: SamplePhoto['details']) {
  const { key, width, height, warnings } = value(await store.receive(bytes));
  for (const size of widthsFor(width)) value(await store.makeSize(key, size));
  return { photo: { ...details, storageKey: key, width, height }, warnings };
}

async function clear(db: D1Database, bucket: R2Bucket): Promise<void> {
  await db.batch(
    ['credit', 'photo', 'series', 'person', 'setting'].map((table) =>
      db.prepare(`DELETE FROM ${table}`),
    ),
  );
  for (let more = true; more;) {
    const { objects, truncated } = await bucket.list();
    if (objects.length > 0) await bucket.delete(objects.map(({ key }) => key));
    more = truncated;
  }
}

function value<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
