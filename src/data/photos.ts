import type { Place } from '../domain/opening';
import { serialisePaper } from '../domain/paper';
import type { Photo } from '../domain/photo';
import { fail, ok, type Result } from '../domain/result';
import { reorder } from './order';
import { toPhoto, type PhotoRow, type StoredPhoto } from './rows';
import { noSeries, seriesExists } from './series-lookup';
import { expecting, insertedId } from './writes';

export interface PhotoRepository {
  /** Adds the photo after the others of its series. */
  add(seriesId: number, photo: Photo): Promise<Result<number>>;
  findById(id: number): Promise<{ seriesId: number; photo: StoredPhoto } | null>;
  findByKey(storageKey: string): Promise<{ id: number; seriesId: number } | null>;
  /** The width of the photo under this key, published or not. */
  width(storageKey: string): Promise<number | null>;
  /** Whether there is any photo at all. */
  any(): Promise<boolean>;
  /** Those of `storageKeys` that a photo has. */
  usedKeys(storageKeys: readonly string[]): Promise<Set<string>>;
  /**
   * Changes everything about a photo except its file, and in the same write the place in the
   * opening of the `others` given. Whether phones show it is the editor's to say.
   */
  update(id: number, photo: Photo, others?: readonly Place[]): Promise<Result<null>>;
  /**
   * Returns the storage key of the file that is now unused. A series left without photos is
   * a draft again.
   */
  delete(id: number): Promise<Result<string>>;
  reorder(seriesId: number, ids: readonly number[]): Promise<Result<null>>;
  /** The width of the photo under this key; null unless it is in a published series. */
  publishedWidth(storageKey: string): Promise<number | null>;
}

export function photoRepository(db: D1Database): PhotoRepository {
  const missing = (id: number) => `No photo with id ${id}`;
  const homeTaken = {
    'UNIQUE constraint failed: photo.series_id, photo.home_position':
      'Another photo of the series has that home position',
  };

  return {
    async findById(id) {
      const row = await db
        .prepare(
          `SELECT p.*, s.slug AS series_slug FROM photo p JOIN series s ON s.id = p.series_id
           WHERE p.id = ?`,
        )
        .bind(id)
        .first<PhotoRow & { series_slug: string }>();
      return row ? { seriesId: row.series_id, photo: toPhoto(row, row.series_slug) } : null;
    },

    findByKey(storageKey) {
      return db
        .prepare('SELECT id, series_id AS seriesId FROM photo WHERE storage_key = ?')
        .bind(storageKey)
        .first<{ id: number; seriesId: number }>();
    },

    width(storageKey) {
      return db
        .prepare('SELECT width FROM photo WHERE storage_key = ?')
        .bind(storageKey)
        .first<number>('width');
    },

    async any() {
      return (await db.prepare('SELECT 1 FROM photo LIMIT 1').first()) !== null;
    },

    async usedKeys(storageKeys) {
      // One parameter, as a query takes no more than 100.
      const { results } = await db
        .prepare(
          'SELECT storage_key FROM photo WHERE storage_key IN (SELECT value FROM json_each(?))',
        )
        .bind(JSON.stringify(storageKeys))
        .all<{ storage_key: string }>();
      return new Set(results.map((row) => row.storage_key));
    },

    publishedWidth(storageKey) {
      return db
        .prepare(
          `SELECT p.width FROM photo p JOIN series s ON s.id = p.series_id
           WHERE p.storage_key = ? AND s.published = 1`,
        )
        .bind(storageKey)
        .first<number>('width');
    },

    add(seriesId, photo) {
      const insert = db
        .prepare(
          `INSERT INTO photo (series_id, storage_key, width, height, alt_es, alt_en,
             starts_developed, title_es, title_en, paper, ink, focus_x, focus_y, home_position,
             on_phone, position)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15,
             (SELECT COALESCE(MAX(position) + 1, 0) FROM photo WHERE series_id = ?1))
           RETURNING id`,
        )
        .bind(
          seriesId,
          photo.storageKey,
          photo.width,
          photo.height,
          ...detailValues(photo),
          Number(photo.onPhone),
        );
      return expecting(
        {
          'UNIQUE constraint failed: photo.storage_key': 'That storage key is in use',
          ...homeTaken,
          'FOREIGN KEY constraint failed': noSeries(seriesId),
        },
        () => insertedId(insert),
      );
    },

    async update(id, photo, others = []) {
      const move = db.prepare('UPDATE photo SET home_position = ? WHERE id = ?');
      const update = db
        .prepare(
          `UPDATE photo SET alt_es = ?, alt_en = ?, starts_developed = ?, title_es = ?,
             title_en = ?, paper = ?, ink = ?, focus_x = ?, focus_y = ?, home_position = ?
           WHERE id = ? RETURNING id`,
        )
        .bind(...detailValues(photo), id);
      return expecting(homeTaken, async () => {
        // The others leave their places first, as no two photos may share one even for a moment.
        const results = await db.batch([
          ...others.map((other) => move.bind(null, other.id)),
          update,
          ...others.map((other) => move.bind(other.homePosition, other.id)),
        ]);
        return results[others.length]?.results.length ? ok(null) : fail(missing(id));
      });
    },

    async delete(id) {
      const [, removed] = await db.batch<{ storage_key: string }>([
        db
          .prepare(
            `UPDATE series SET published = 0
             WHERE id = (SELECT series_id FROM photo WHERE id = ?1)
               AND NOT EXISTS (SELECT 1 FROM photo WHERE series_id = series.id AND id <> ?1)`,
          )
          .bind(id),
        db.prepare('DELETE FROM photo WHERE id = ? RETURNING storage_key').bind(id),
      ]);
      const key = removed?.results[0]?.storage_key;
      return key === undefined ? fail(missing(id)) : ok(key);
    },

    async reorder(seriesId, ids) {
      if (!(await seriesExists(db, seriesId))) return fail(noSeries(seriesId));
      return reorder(db, { table: 'photo', where: { column: 'series_id', value: seriesId } }, ids);
    },
  };
}

/** The editable values of a photo, in the column order shared by insert and update. */
function detailValues(photo: Photo) {
  return [
    photo.alt.es,
    photo.alt.en,
    Number(photo.startsDeveloped),
    photo.title?.es ?? null,
    photo.title?.en ?? null,
    photo.paper && serialisePaper(photo.paper),
    photo.ink,
    photo.focus.x,
    photo.focus.y,
    photo.homePosition,
  ];
}
