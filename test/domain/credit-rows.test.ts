import { describe, expect, it } from 'vitest';
import type { Role } from '../../src/domain/credits';
import { resolveCredits, rowsOfCredits } from '../../src/domain/credit-rows';
import { person } from '../support/builders';

const known = [person('Ada Invented'), person('Jose Invented')];
const row = (roles: string, name: string) => ({
  roles: roles.split(' ').filter(Boolean),
  name,
});

describe('resolveCredits', () => {
  it('takes any run of white space in a name as one space', () => {
    const resolved = resolveCredits(
      [
        row('model', 'Ada\u00a0\u00a0Invented'),
        row('hair', 'Bo \t  New'),
        row('retouch', 'Bo\u202fNew'),
      ],
      known,
    );

    expect(resolved).toMatchObject({
      ok: true,
      newPeople: [{ name: 'Bo New', slug: 'bo-new' }],
      credits: [{ slug: 'ada-invented' }, { slug: 'bo-new' }, { slug: 'bo-new' }],
    });
  });

  it('refuses a name above 120 characters', () => {
    const resolved = resolveCredits([row('model', 'a'.repeat(121))], known);

    expect(resolved).toEqual({ ok: false, problem: 'long', row: 0 });
    expect(resolveCredits([row('model', 'a'.repeat(120))], known).ok).toBe(true);
  });

  it('uses a known person by name, however it is written, and keeps the order', () => {
    const resolved = resolveCredits(
      [row('makeup', '  ADA invented '), row('model', 'Ada Invented')],
      known,
    );

    expect(resolved).toEqual({
      ok: true,
      newPeople: [],
      credits: [
        { role: 'makeup', slug: 'ada-invented' },
        { role: 'model', slug: 'ada-invented' },
      ],
    });
  });

  it('makes a person once for a new name, with an address nobody has', () => {
    const resolved = resolveCredits(
      [row('model', 'José Invented'), row('hair', 'josé invented '), row('retouch', 'Bo')],
      known,
    );

    expect(resolved).toMatchObject({
      ok: true,
      newPeople: [
        { name: 'José Invented', slug: 'jose-invented-2', url: null },
        { name: 'Bo', slug: 'bo' },
      ],
      credits: [{ slug: 'jose-invented-2' }, { slug: 'jose-invented-2' }, { slug: 'bo' }],
    });
  });

  it('gives each of the roles of a row a credit, in role order, row after row', () => {
    const resolved = resolveCredits(
      [row('hair makeup', 'Bo'), row('model', 'Ada Invented')],
      known,
    );

    expect(resolved).toMatchObject({
      ok: true,
      newPeople: [{ slug: 'bo' }],
      credits: [
        { role: 'makeup', slug: 'bo' },
        { role: 'hair', slug: 'bo' },
        { role: 'model', slug: 'ada-invented' },
      ],
    });
  });

  it('refuses a name with no role, saying which row', () => {
    const resolved = resolveCredits([row('model', 'Bo'), row('', 'Cy')], known);

    expect(resolved).toEqual({ ok: false, problem: 'role', row: 1 });
  });

  it('ignores a row without a name, whatever is ticked in it', () => {
    expect(resolveCredits([row('', ''), row('model hair', ' ')], [])).toMatchObject({
      ok: true,
      credits: [],
    });
  });

  it('ignores a row without a name', () => {
    const resolved = resolveCredits([row('model', '  '), row('hair', 'Bo')], []);

    expect(resolved).toMatchObject({ ok: true, credits: [{ role: 'hair', slug: 'bo' }] });
  });

  it.each([
    ['an unknown role', [row('model', 'Bo'), row('chef', 'Cy')], 'role', 1],
    ['a name with nothing to make an address from', [row('model', '???')], 'name', 0],
    ['one person twice in a role', [row('model', 'Bo'), row('model', 'BO')], 'twice', 1],
  ])('refuses %s, saying which row', (_name, rows, problem, at) => {
    expect(resolveCredits(rows, known)).toEqual({ ok: false, problem, row: at });
  });
});

describe('rowsOfCredits', () => {
  const [ana, bea] = [person('Ana Invented'), person('Bea Invented')];
  const credit = (role: Role, who: typeof ana) => ({ role, person: who });
  const typed = (credits: Parameters<typeof rowsOfCredits>[0]) =>
    rowsOfCredits(credits).map(({ name, roles }) => `${name.slice(0, 3)} ${roles.join(' ')}`);

  it('puts a person after those who come before them in any of their roles', () => {
    const credits = [credit('styling', bea), credit('makeup', ana), credit('makeup', bea)];

    expect(typed(credits)).toEqual(['Ana makeup', 'Bea makeup styling']);
  });

  it('gives a person a second row only where two roles have opposite orders', () => {
    const credits = [
      credit('hair', ana),
      credit('hair', bea),
      credit('makeup', bea),
      credit('makeup', ana),
    ];

    expect(typed(credits)).toEqual(['Ana hair', 'Bea makeup hair', 'Ana makeup']);
  });
});
