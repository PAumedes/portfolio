/** The statements that write a series and its credits, for each way of saving them. */
import type { NewCredits } from '../domain/credit-rows';
import { serialisePaper } from '../domain/paper';
import type { Series } from '../domain/series';

export type Value = string | number | null;

/** The columns that hold what is given of a series, with their values, in the order of insert. */
export function columnsOf(series: Partial<Series>): [column: string, value: Value][] {
  const { title, paper, published } = series;
  const columns: [string, Value | undefined][] = [
    ['slug', series.slug],
    ['title_es', title?.es],
    ['title_en', title?.en],
    ['category', series.category],
    ['publication', series.publication],
    ['paper', paper && serialisePaper(paper)],
    ['ink', series.ink],
    ['layout', series.layout],
    ['feather', series.feather],
    ['home_position', series.homePosition],
    ['published', published === undefined ? undefined : Number(published)],
  ];
  return columns.filter((column): column is [string, Value] => column[1] !== undefined);
}

/** The column names are those of `columnsOf`, never anything typed. */
export const updateSeries = (columns: readonly [string, Value][]) =>
  `UPDATE series SET ${columns.map(([column]) => `${column} = ?, `).join('')}updated_at = CURRENT_TIMESTAMP`;

/** The new people of some credits, to be added before them. */
export function insertPeople(db: D1Database, { newPeople }: NewCredits): D1PreparedStatement[] {
  const person = db.prepare('INSERT INTO person (name, slug, url) VALUES (?, ?, ?)');
  return newPeople.map(({ name, slug, url }) => person.bind(name, slug, url));
}

export const clearCredits = (db: D1Database, id: number): D1PreparedStatement =>
  db.prepare('DELETE FROM credit WHERE series_id = ?').bind(id);

/** Each person by their address, in the order given. */
export function insertCredits(
  db: D1Database,
  id: number,
  { credits }: NewCredits,
): D1PreparedStatement[] {
  const insert = db.prepare(
    `INSERT INTO credit (series_id, person_id, role, position)
     VALUES (?, (SELECT id FROM person WHERE slug = ?), ?, ?)`,
  );
  return credits.map(({ slug, role }, position) => insert.bind(id, slug, role, position));
}
