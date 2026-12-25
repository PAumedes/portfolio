/** Replaces everything in a database and a bucket with a sample. Only ever local ones. */
import { peopleRepository } from '../../src/data/people';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import { settingsRepository } from '../../src/data/settings';
import { createPhoto } from '../../src/domain/photo';
import type { Result } from '../../src/domain/result';
import type { Sample } from './manifest';

export interface Image {
  readonly bytes: Uint8Array;
  readonly width: number;
  readonly height: number;
}

export async function load(
  db: D1Database,
  bucket: R2Bucket,
  sample: Sample,
  image: (file: string) => Promise<Image>,
): Promise<void> {
  await clear(db, bucket);
  const people = peopleRepository(db);
  const ids = new Map<string, number>();
  for (const person of sample.people) ids.set(person.name, value(await people.create(person)));

  const allSeries = seriesRepository(db);
  const photos = photoRepository(db);
  let stored = 0;
  for (const one of sample.series) {
    const id = value(await allSeries.create(one.series));
    value(
      await allSeries.setCredits(
        id,
        one.credits.map(({ name, role }) => ({ personId: ids.get(name) ?? 0, role })),
      ),
    );
    for (const { file, details } of one.photos) {
      const { bytes, width, height } = await image(file);
      // A new key for new contents, so a browser never shows the photo of an earlier sample.
      const storageKey = `sample/${stored++}-${await fingerprint(bytes)}.jpg`;
      await bucket.put(storageKey, bytes, { httpMetadata: { contentType: 'image/jpeg' } });
      value(await photos.add(id, value(createPhoto({ ...details, storageKey, width, height }))));
    }
  }
  await settingsRepository(db).write(sample.settings);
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

async function fingerprint(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest.slice(0, 8))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function value<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
