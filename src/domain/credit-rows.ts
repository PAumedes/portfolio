/** Credits as they are typed: on each row a person's name and what they did. */
import { parseRole, ROLES, type Credit, type Role } from './credits';
import { charactersIn, MOST_CHARACTERS } from './limits';
import { cleanName, createPerson, personKey, type Person } from './person';
import { slugFromName, withNumber, type Slug } from './slug';

export interface CreditRow {
  readonly roles: readonly string[];
  readonly name: string;
}

/**
 * The rows that stored credits are typed as: one for each person with all their roles, placed so
 * that saving them leaves the people of every role in the order they were in. That is where the
 * person is first credited, or after those who come before them in one of their roles. Only
 * where two roles have opposite orders does a person take a second row.
 */
export function rowsOfCredits(credits: readonly Credit<Person>[]): CreditRow[] {
  const people = [...new Map(credits.map(({ person }) => [person.slug, person])).values()];
  /** Those of each role who have no row yet, in order. */
  const waiting = new Map(
    ROLES.map((role) => [
      role,
      credits.filter((one) => one.role === role).map((one) => one.person.slug),
    ]),
  );
  const rolesWaiting = (slug: Slug) => ROLES.filter((role) => waiting.get(role)?.includes(slug));
  const rolesNext = (slug: Slug) => ROLES.filter((role) => waiting.get(role)?.[0] === slug);
  const isReady = ({ slug }: Person) => {
    const next = rolesNext(slug).length;
    return next > 0 && next === rolesWaiting(slug).length;
  };

  const rows: CreditRow[] = [];
  for (;;) {
    // With nobody ready, the orders cross: the first who is next anywhere takes those roles.
    const person = people.find(isReady) ?? people.find(({ slug }) => rolesNext(slug).length > 0);
    if (!person) return rows;
    const roles = rolesNext(person.slug);
    for (const role of roles) waiting.get(role)?.shift();
    rows.push({ name: person.name, roles });
  }
}

export interface NewCredits {
  /** Those named who are not known yet. */
  readonly newPeople: readonly Person[];
  /** In the order of the rows, each person by their address. */
  readonly credits: readonly { readonly role: Role; readonly slug: Slug }[];
}

export type CreditProblem = 'role' | 'name' | 'long' | 'twice';

export type Resolved =
  | ({ readonly ok: true } & NewCredits)
  | { readonly ok: false; readonly problem: CreditProblem; readonly row: number };

/**
 * A name that is a known one, but for case and space around it, is that person; any other is
 * someone new. Rows without a name are ignored. Nothing is resolved unless every row is.
 */
export function resolveCredits(rows: readonly CreditRow[], known: readonly Person[]): Resolved {
  const byName = new Map(known.map((person) => [personKey(person.name), person]));
  const taken = new Set<string>(known.map(({ slug }) => slug));
  const newPeople: Person[] = [];
  const credits: { role: Role; slug: Slug }[] = [];

  for (const [row, { roles: ticked, name }] of rows.entries()) {
    if (!name.trim()) continue;
    if (ticked.length === 0 || !ticked.every((role) => parseRole(role).ok)) {
      return { ok: false, problem: 'role', row };
    }

    if (charactersIn(cleanName(name)) > MOST_CHARACTERS.name) {
      return { ok: false, problem: 'long', row };
    }

    let person = byName.get(personKey(name));
    if (!person) {
      const made = newPerson(name, taken);
      if (!made) return { ok: false, problem: 'name', row };
      person = made;
      newPeople.push(made);
      byName.set(personKey(name), made);
      taken.add(made.slug);
    }
    const { slug } = person;
    for (const role of ROLES.filter((one) => ticked.includes(one))) {
      if (credits.some((one) => one.role === role && one.slug === slug)) {
        return { ok: false, problem: 'twice', row };
      }
      credits.push({ role, slug });
    }
  }
  return { ok: true, newPeople, credits };
}

/** A person at an address nobody has; null for a name that makes none. */
function newPerson(name: string, taken: ReadonlySet<string>): Person | null {
  const plain = slugFromName(name);
  if (!plain.ok) return null;
  let slug = plain.value;
  for (let number = 2; taken.has(slug); number++) slug = withNumber(plain.value, number);
  const made = createPerson({ name, slug });
  return made.ok ? made.value : null;
}
