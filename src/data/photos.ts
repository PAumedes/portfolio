import { serialisePaper } from '../domain/paper';
import type { Photo } from '../domain/photo';
import { fail, ok, type Result } from '../domain/result';
import { reorder } from './order';
import { noSeries, seriesExists } from './series-lookup';
import { changingOne, expecting, insertedId } from './writes';

export interface PhotoRepository {
  /** Adds the photo after the others of its series. */
  add(seriesId: number, photo: Photo): Promise<Result<number>>;
  /** Changes everything about a photo except its file. */
  update(id: number, photo: Photo): Promise<Result<null>>;
  /** Returns the storage key of the file that is now unused. */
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
             position)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14,
             (SELECT COALESCE(MAX(position) + 1, 0) FROM photo WHERE series_id = ?1))
           RETURNING id`,
        )
        .bind(seriesId, photo.storageKey, photo.width, photo.height, ...detailValues(photo));
      return expecting(
        {
          'UNIQUE constraint failed: photo.storage_key': 'That storage key is in use',
          ...homeTaken,
          'FOREIGN KEY constraint failed': noSeries(seriesId),
        },
        () => insertedId(insert),
      );
    },

    update(id, photo) {
      const update = db
        .prepare(
          `UPDATE photo SET alt_es = ?, alt_en = ?, starts_developed = ?, title_es = ?,
             title_en = ?, paper = ?, ink = ?, focus_x = ?, focus_y = ?, home_position = ?
           WHERE id = ? RETURNING id`,
        )
        .bind(...detailValues(photo), id);
      return expecting(homeTaken, () => changingOne(update, missing(id)));
    },

    async delete(id) {
      const key = await db
        .prepare('DELETE FROM photo WHERE id = ? RETURNING storage_key')
        .bind(id)
        .first<string>('storage_key');
      return key === null ? fail(missing(id)) : ok(key);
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
