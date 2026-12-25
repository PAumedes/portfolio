import type { Person } from '../domain/person';
import type { Result } from '../domain/result';
import { toPerson, type PersonRow, type StoredPerson } from './rows';
import { changingOne, expecting, insertedId } from './writes';

export interface PeopleRepository {
  /** By name, each with the number of series that credit them. */
  list(): Promise<(StoredPerson & { readonly seriesCount: number })[]>;
  findById(id: number): Promise<StoredPerson | null>;
  findBySlug(slug: string): Promise<StoredPerson | null>;
  create(person: Person): Promise<Result<number>>;
  update(id: number, person: Person): Promise<Result<null>>;
  /** Refused while the person has credits. */
  delete(id: number): Promise<Result<null>>;
}

export function peopleRepository(db: D1Database): PeopleRepository {
  const taken = (person: Person) => `There is already a person at "${person.slug}"`;
  const missing = (id: number) => `No person with id ${id}`;

  const findBy = async (column: 'id' | 'slug', value: string | number) => {
    const row = await db
      .prepare(`SELECT id, name, slug, url FROM person WHERE ${column} = ?`)
      .bind(value)
      .first<PersonRow>();
    return row ? toPerson(row) : null;
  };

  return {
    findById: (id) => findBy('id', id),

    findBySlug: (slug) => findBy('slug', slug),

    async list() {
      const { results } = await db
        .prepare(
          `SELECT p.id, p.name, p.slug, p.url, COUNT(DISTINCT c.series_id) AS series_count
           FROM person p LEFT JOIN credit c ON c.person_id = p.id
           GROUP BY p.id ORDER BY p.name COLLATE NOCASE, p.id`,
        )
        .all<PersonRow & { series_count: number }>();
      return results.map(({ series_count: seriesCount, ...row }) => ({
        ...toPerson(row),
        seriesCount,
      }));
    },

    create(person) {
      const insert = db
        .prepare('INSERT INTO person (name, slug, url) VALUES (?, ?, ?) RETURNING id')
        .bind(person.name, person.slug, person.url);
      return expecting({ 'UNIQUE constraint failed': taken(person) }, () => insertedId(insert));
    },

    update(id, person) {
      const update = db
        .prepare('UPDATE person SET name = ?, slug = ?, url = ? WHERE id = ? RETURNING id')
        .bind(person.name, person.slug, person.url, id);
      return expecting({ 'UNIQUE constraint failed': taken(person) }, () =>
        changingOne(update, missing(id)),
      );
    },

    delete(id) {
      const remove = db.prepare('DELETE FROM person WHERE id = ? RETURNING id').bind(id);
      return expecting({ 'FOREIGN KEY constraint failed': 'This person still has credits' }, () =>
        changingOne(remove, missing(id)),
      );
    },
  };
}
