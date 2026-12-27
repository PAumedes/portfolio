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
 * The rows that stored credits are typed as: one for each person, where they are first credited,
 * with all their roles.
 */
export function rowsOfCredits(credits: readonly Credit<Person>[]): CreditRow[] {
  const rows = new Map<Slug, { name: string; roles: Role[] }>();
  for (const { role, person } of credits) {
    const row = rows.get(person.slug) ?? { name: person.name, roles: [] };
    rows.set(person.slug, row);
    row.roles.push(role);
  }
  return [...rows.values()];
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
