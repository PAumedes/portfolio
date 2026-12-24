import { createPerson, type Person } from '../domain/person';
import { intact } from './corrupt';

export type Stored<T> = T & { readonly id: number };

export type StoredPerson = Stored<Person>;

export interface PersonRow {
  id: number;
  name: string;
  slug: string;
  url: string | null;
}

export function toPerson({ id, ...row }: PersonRow): StoredPerson {
  return { id, ...intact(createPerson(row), `person "${row.slug}"`) };
}
