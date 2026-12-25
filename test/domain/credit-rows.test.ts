import { describe, expect, it } from 'vitest';
import { resolveCredits } from '../../src/domain/credit-rows';
import { person } from '../support/builders';

const known = [person('Ada Invented'), person('Jose Invented')];
const row = (role: string, name: string) => ({ role, name });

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
