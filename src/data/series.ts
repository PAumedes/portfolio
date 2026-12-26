import type { NewCredits } from '../domain/credit-rows';
import type { Role } from '../domain/credits';
import { serialisePaper } from '../domain/paper';
import { fail, ok, type Result } from '../domain/result';
import type { Series } from '../domain/series';
import { reorder } from './order';
import { noSeries, seriesExists } from './series-lookup';
import {
  toCredit,
  toPhoto,
  toSeries,
  type CreditRow,
  type PhotoRow,
  type SeriesRow,
  type StoredSeries,
} from './rows';
import { changingOne, expecting, insertedId } from './writes';

export interface CreditEntry {
  readonly personId: number;
  readonly role: Role;
}

export interface SeriesRepository {
  /** Drafts too, in the order set in the admin. */
  listAll(): Promise<StoredSeries[]>;
  findById(id: number): Promise<StoredSeries | null>;
  /** In the order set in the admin. */
  listPublished(): Promise<StoredSeries[]>;
  /** The published series of the home page rack, in rack order. */
  listRack(): Promise<StoredSeries[]>;
  listPublishedByPerson(personSlug: string): Promise<StoredSeries[]>;
  findPublishedBySlug(slug: string): Promise<StoredSeries | null>;
  create(series: Series): Promise<Result<number>>;
  update(id: number, series: Series): Promise<Result<null>>;
  /** Returns the storage keys of the files that are now unused. */
  delete(id: number): Promise<Result<string[]>>;
  reorder(ids: readonly number[]): Promise<Result<null>>;
  /** Replaces all credits; the order given is the order shown. */
  setCredits(id: number, credits: readonly CreditEntry[]): Promise<Result<null>>;
  /** The same with each person by address, creating the new ones. All or nothing. */
  saveCredits(id: number, credits: NewCredits): Promise<Result<null>>;
  /** Makes these the series of the home page rack, in this order, and no others. */
  setRack(ids: readonly number[]): Promise<Result<null>>;
}

export function seriesRepository(db: D1Database): SeriesRepository {
  const taken = (series: Series) => `There is already a series at "${series.slug}"`;

  /** Deletes the credits of a series, then runs `inserts`, with `before` ahead of both. */
  const replaceCredits = async (
    id: number,
    inserts: readonly D1PreparedStatement[],
    before: readonly D1PreparedStatement[] = [],
  ): Promise<Result<null>> => {
    if (!(await seriesExists(db, id))) return fail(noSeries(id));
    const clear = db.prepare('DELETE FROM credit WHERE series_id = ?').bind(id);
    return expecting(
      {
        'UNIQUE constraint failed': 'The same person is credited twice for one role',
        'FOREIGN KEY constraint failed': 'A credited person does not exist',
        // What an address that no person has comes to.
        'NOT NULL constraint failed': 'A credited person does not exist',
      },
      async () => {
        await db.batch([...before, clear, ...inserts]);
        return ok(null);
      },
    );
  };

  return {
    listAll: () => readSeries(db, { where: '1' }),

    async findById(id) {
      const [found] = await readSeries(db, { where: 's.id = ?', params: [id] });
      return found ?? null;
    },

    listPublished: () => readSeries(db, { where: 's.published = 1' }),

    listRack: () =>
      readSeries(db, {
        where: 's.published = 1 AND s.home_position IS NOT NULL',
        orderBy: 's.home_position, s.position, s.id',
      }),

    listPublishedByPerson: (personSlug) =>
      readSeries(db, {
        where: `s.published = 1 AND EXISTS (
          SELECT 1 FROM credit own JOIN person who ON who.id = own.person_id
          WHERE own.series_id = s.id AND who.slug = ?)`,
        params: [personSlug],
      }),

    async findPublishedBySlug(slug) {
      const [found] = await readSeries(db, {
        where: 's.published = 1 AND s.slug = ?',
        params: [slug],
      });
      return found ?? null;
    },

    create(series) {
      const insert = db
        .prepare(
          `INSERT INTO series (slug, title_es, title_en, category, publication, paper, ink, layout,
             feather, home_position, published, position)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
             (SELECT COALESCE(MAX(position) + 1, 0) FROM series))
           RETURNING id`,
        )
        .bind(...columnValues(series));
      return expecting({ 'UNIQUE constraint failed': taken(series) }, () => insertedId(insert));
    },

    update(id, series) {
      const update = db
        .prepare(
          `UPDATE series SET slug = ?, title_es = ?, title_en = ?, category = ?, publication = ?,
             paper = ?, ink = ?, layout = ?, feather = ?, home_position = ?, published = ?,
             updated_at = CURRENT_TIMESTAMP
           WHERE id = ? RETURNING id`,
        )
        .bind(...columnValues(series), id);
      return expecting({ 'UNIQUE constraint failed': taken(series) }, () =>
        changingOne(update, noSeries(id)),
      );
    },

    async delete(id) {
      const [photos, removed] = await db.batch<{ storage_key: string }>([
        db.prepare('SELECT storage_key FROM photo WHERE series_id = ?').bind(id),
        db.prepare('DELETE FROM series WHERE id = ? RETURNING id').bind(id),
      ]);
      if (!removed?.results.length) return fail(noSeries(id));
      return ok((photos?.results ?? []).map((row) => row.storage_key));
    },

    reorder: (ids) => reorder(db, { table: 'series' }, ids),

    setCredits(id, credits) {
      const insert = db.prepare(
        'INSERT INTO credit (series_id, person_id, role, position) VALUES (?, ?, ?, ?)',
      );
      return replaceCredits(
        id,
        credits.map(({ personId, role }, position) => insert.bind(id, personId, role, position)),
      );
    },

    saveCredits(id, { newPeople, credits }) {
      const person = db.prepare('INSERT INTO person (name, slug, url) VALUES (?, ?, ?)');
      const insert = db.prepare(
        `INSERT INTO credit (series_id, person_id, role, position)
         VALUES (?, (SELECT id FROM person WHERE slug = ?), ?, ?)`,
      );
      return replaceCredits(
        id,
        credits.map(({ slug, role }, position) => insert.bind(id, slug, role, position)),
        newPeople.map(({ name, slug, url }) => person.bind(name, slug, url)),
      );
    },

    async setRack(ids) {
      const { results } = await db.prepare('SELECT id FROM series').all<{ id: number }>();
      const known = new Set(results.map((row) => row.id));
      if (new Set(ids).size !== ids.length || !ids.every((id) => known.has(id))) {
        return fail('The rack lists each of its series once');
      }
      const place = db.prepare('UPDATE series SET home_position = ? WHERE id = ?');
      await db.batch([
        db.prepare('UPDATE series SET home_position = NULL'),
        ...ids.map((id, position) => place.bind(position, id)),
      ]);
      return ok(null);
    },
  };
}

/** The values of a series in the column order shared by insert and update. */
function columnValues(series: Series) {
  return [
    series.slug,
    series.title.es,
    series.title.en,
    series.category,
    series.publication,
    serialisePaper(series.paper),
    series.ink,
    series.layout,
    series.feather,
    series.homePosition,
    Number(series.published),
  ];
}

interface Selection {
  /** A condition on the series table, aliased `s`. Constant SQL; values go in `params`. */
  readonly where: string;
  readonly params?: readonly (string | number)[];
  readonly orderBy?: string;
}

/** Three queries however many series match: the series, then all their photos and credits. */
async function readSeries(
  db: D1Database,
  { where, params = [], orderBy = 's.position, s.id' }: Selection,
): Promise<StoredSeries[]> {
  const query = (sql: string) => db.prepare(sql).bind(...params);
  const [series, photos, credits] = await db.batch([
    query(`SELECT s.* FROM series s WHERE ${where} ORDER BY ${orderBy}`),
    query(`SELECT p.* FROM photo p JOIN series s ON s.id = p.series_id
           WHERE ${where} ORDER BY p.position, p.id`),
    query(`SELECT c.series_id, c.role, person.id, person.name, person.slug, person.url
           FROM credit c
           JOIN series s ON s.id = c.series_id
           JOIN person ON person.id = c.person_id
           WHERE ${where} ORDER BY c.position`),
  ]);

  const photosOf = Map.groupBy((photos?.results ?? []) as PhotoRow[], (row) => row.series_id);
  const creditsOf = Map.groupBy((credits?.results ?? []) as CreditRow[], (row) => row.series_id);

  return ((series?.results ?? []) as SeriesRow[]).map((row) => ({
    ...toSeries(row),
    updatedAt: row.updated_at,
    photos: (photosOf.get(row.id) ?? []).map((photo) => toPhoto(photo, row.slug)),
    credits: (creditsOf.get(row.id) ?? []).map((credit) => toCredit(credit, row.slug)),
  }));
}
