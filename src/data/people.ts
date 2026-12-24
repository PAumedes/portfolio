import type { Person } from '../domain/person';
import type { Result } from '../domain/result';
import { toPerson, type PersonRow, type StoredPerson } from './rows';
import { changingOne, expecting, insertedId } from './writes';

export interface PeopleRepository {
  findBySlug(slug: string): Promise<StoredPerson | null>;
  create(person: Person): Promise<Result<number>>;
  update(id: number, person: Person): Promise<Result<null>>;
  /** Refused while the person has credits. */
  delete(id: number): Promise<Result<null>>;
}

export function peopleRepository(db: D1Database): PeopleRepository {
  const taken = (person: Person) => `There is already a person at "${person.slug}"`;
  const missing = (id: number) => `No person with id ${id}`;

  return {
    async findBySlug(slug) {
      const row = await db
        .prepare('SELECT id, name, slug, url FROM person WHERE slug = ?')
        .bind(slug)
        .first<PersonRow>();
      return row ? toPerson(row) : null;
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
