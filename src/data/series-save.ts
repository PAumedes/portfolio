/**
 * Everything the editor holds of a series, saved in one batch, which D1 runs as one
 * transaction. The batch begins by asking whether the series is still as it was read; if it is
 * not, that statement fails and nothing of the batch is done.
 */
import type { NewCredits } from '../domain/credit-rows';
import type { Series } from '../domain/series';
import {
  clearCredits,
  columnsOf,
  insertCredits,
  insertPeople,
  updateSeries,
} from './series-writes';

/** What to write of a series. What is absent is not touched. */
export interface SeriesWrite {
  readonly series?: Partial<Series>;
  /** The last place on the home page, or none. */
  readonly onHome?: boolean;
  /** Every photo, in its new order. */
  readonly order?: readonly number[];
  /** The photos it opens with, in the order they do. */
  readonly openings?: readonly number[];
  /** The photo chosen for phones; null to leave it to them. */
  readonly onPhone?: number | null;
  readonly credits?: NewCredits;
}

/** `changed`: the series is not as it was read. `peopleChanged`: nor are the people. */
export type Saved = 'saved' | 'changed' | 'slugTaken' | 'peopleChanged';

/**
 * All that a save writes or counts on, as one text: of the series, its photos' places and its
 * credits. A photo's description, focus point and colours are not part of it. Null for no
 * series.
 */
const REVISION = `(SELECT json_array(
  slug, title_es, title_en, category, publication, paper, ink, layout, feather, home_position,
  published,
  (SELECT json_group_array(json_array(id, position, home_position, on_phone)) FROM
    (SELECT id, position, home_position, on_phone FROM photo WHERE series_id = ?1 ORDER BY id)),
  (SELECT json_group_array(json_array(person_id, role, position)) FROM
    (SELECT person_id, role, position FROM credit WHERE series_id = ?1
     ORDER BY position, person_id, role))
  ) FROM series WHERE id = ?1)`;

export async function readRevision(db: D1Database, id: number): Promise<string | null> {
  return db.prepare(`SELECT ${REVISION} AS revision`).bind(id).first<string>('revision');
}

/**
 * Fails, with the batch it is in, unless the revision is still `revision`: it then tries to add
 * a setting with no value, which the table does not take. It adds nothing otherwise.
 */
const unlessAsRead = (db: D1Database, id: number, revision: string) =>
  db
    .prepare(`INSERT INTO setting (key, value) SELECT 'unsaved', NULL WHERE ${REVISION} IS NOT ?2`)
    .bind(id, revision);

/** What a failed batch comes to, by the message of SQLite. */
const FAILURES: readonly (readonly [string, Exclude<Saved, 'saved'>])[] = [
  ['NOT NULL constraint failed: setting.value', 'changed'],
  ['UNIQUE constraint failed: series.slug', 'slugTaken'],
  ['UNIQUE constraint failed: person.slug', 'peopleChanged'],
  // A credited address that no person has any more.
  ['NOT NULL constraint failed: credit.person_id', 'peopleChanged'],
];

function columns(db: D1Database, id: number, { series = {}, onHome }: SeriesWrite) {
  const written = columnsOf(series);
  if (written.length === 0 && onHome === undefined) return [];
  // The update of the columns ends in the time of change, which the place follows.
  const place = {
    true: ', home_position = (SELECT COALESCE(MAX(home_position) + 1, 0) FROM series)',
    false: ', home_position = NULL',
    undefined: '',
  }[`${onHome}`];
  const sql = `${updateSeries(written)}${place} WHERE id = ?`;
  return [db.prepare(sql).bind(...written.map(([, value]) => value), id)];
}

function order(db: D1Database, id: number, { order: ids = [] }: SeriesWrite) {
  const move = db.prepare('UPDATE photo SET position = ? WHERE id = ? AND series_id = ?');
  return ids.map((photo, position) => move.bind(position, photo, id));
}

/** Every place is left before any is taken, as no two photos may share one even for a moment. */
function openings(db: D1Database, id: number, { openings: ids }: SeriesWrite) {
  if (!ids) return [];
  const leave = db
    .prepare(
      'UPDATE photo SET home_position = NULL WHERE series_id = ? AND home_position IS NOT NULL',
    )
    .bind(id);
  const take = db.prepare('UPDATE photo SET home_position = ? WHERE id = ? AND series_id = ?');
  return [leave, ...ids.map((photo, place) => take.bind(place, photo, id))];
}

/** The one chosen is let go of first, as a series has no two of them even for a moment. */
function onPhone(db: D1Database, id: number, { onPhone: chosen }: SeriesWrite) {
  if (chosen === undefined) return [];
  const leave = db
    .prepare('UPDATE photo SET on_phone = 0 WHERE series_id = ? AND on_phone = 1')
    .bind(id);
  const take = db.prepare('UPDATE photo SET on_phone = 1 WHERE id = ? AND series_id = ?');
  return chosen === null ? [leave] : [leave, take.bind(chosen, id)];
}

function credits(db: D1Database, id: number, { credits: given }: SeriesWrite) {
  if (!given) return [];
  return [...insertPeople(db, given), clearCredits(db, id), ...insertCredits(db, id, given)];
}

/** Writes `write`, all of it or none, only while the series is still at `revision`. */
export async function saveSeries(
  db: D1Database,
  id: number,
  revision: string,
  write: SeriesWrite,
): Promise<Saved> {
  const statements = [columns, order, openings, onPhone, credits].flatMap((part) =>
    part(db, id, write),
  );
  if (statements.length === 0) return 'saved';
  try {
    await db.batch([unlessAsRead(db, id, revision), ...statements]);
    return 'saved';
  } catch (error) {
    const failure = FAILURES.find(([message]) => String(error).includes(message));
    if (failure) return failure[1];
    throw error;
  }
}
