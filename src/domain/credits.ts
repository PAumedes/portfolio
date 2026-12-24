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
