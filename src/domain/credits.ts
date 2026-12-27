import { parseChoice } from './choice';
import type { Result } from './result';

/** In display order. */
export const ROLES = ['model', 'agency', 'makeup', 'hair', 'styling', 'retouch'] as const;

export type Role = (typeof ROLES)[number];

export interface Credit<Who> {
  readonly role: Role;
  readonly person: Who;
}

export interface CreditGroup<Who> {
  readonly role: Role;
  readonly people: readonly Who[];
}

export function parseRole(input: string): Result<Role> {
  return parseChoice(ROLES, input, 'role');
}

/** Groups in role order, keeping the given order of people. Roles without anyone are absent. */
export function groupByRole<Who>(credits: readonly Credit<Who>[]): CreditGroup<Who>[] {
  return ROLES.map((role) => ({
    role,
    people: credits.filter((credit) => credit.role === role).map((credit) => credit.person),
  })).filter((group) => group.people.length > 0);
}

/** Roles that the same people hold, told together: "makeup and hair". */
export interface SharedRoles<Who> {
  readonly roles: readonly Role[];
  readonly people: readonly Who[];
}

/**
 * Roles held by exactly the same people, each set once, in the order of its first role and with
 * the people as that role has them. A person is who has their address.
 */
export function groupByPeople<Who extends { readonly slug: string }>(
  credits: readonly Credit<Who>[],
): SharedRoles<Who>[] {
  const shared = new Map<string, { roles: Role[]; people: readonly Who[] }>();
  for (const { role, people } of groupByRole(credits)) {
    // No address has a space in it.
    const who = people
      .map(({ slug }) => slug)
      .toSorted()
      .join(' ');
    const group = shared.get(who);
    if (group) group.roles.push(role);
    else shared.set(who, { roles: [role], people });
  }
  return [...shared.values()];
}
