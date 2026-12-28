import { describe, expect, it } from 'vitest';
import { groupByPeople, groupByRole, parseRole, ROLES } from '../../src/domain/credits';
import { errorOf, valueOf } from '../support/result';

describe('credit roles', () => {
  it('are listed in display order', () => {
    expect(ROLES).toEqual(['model', 'agency', 'makeup', 'hair', 'styling', 'retouch']);
  });

  it('parses a known role and rejects others', () => {
    expect(valueOf(parseRole('hair'))).toBe('hair');
    expect(errorOf(parseRole('photographer'))).toContain('role');
  });
});

describe('groupByRole', () => {
  it('orders groups by role, keeps the order of people and leaves out empty roles', () => {
    const credits = [
      { role: 'retouch', person: 'Rita' },
      { role: 'model', person: 'Berta' },
      { role: 'makeup', person: 'Mara' },
      { role: 'model', person: 'Ana' },
    ] as const;

    expect(groupByRole(credits)).toEqual([
      { role: 'model', people: ['Berta', 'Ana'] },
      { role: 'makeup', people: ['Mara'] },
      { role: 'retouch', people: ['Rita'] },
    ]);
  });

  it('is empty without credits', () => {
    expect(groupByRole([])).toEqual([]);
  });
});

describe('groupByPeople', () => {
  const who = (slug: string) => ({ slug });
  const [ada, bo, cy] = [who('ada'), who('bo'), who('cy')];

  it('puts together the roles held by exactly the same people, by the first of them', () => {
    const credits = [
      { role: 'styling', person: bo },
      { role: 'hair', person: bo },
      { role: 'model', person: ada },
      { role: 'makeup', person: bo },
      { role: 'retouch', person: cy },
    ] as const;

    expect(groupByPeople(credits)).toEqual([
      { roles: ['model'], people: [ada] },
      { roles: ['makeup', 'hair', 'styling'], people: [bo] },
      { roles: ['retouch'], people: [cy] },
    ]);
  });

  it('keeps apart roles that share only some of their people', () => {
    const credits = [
      { role: 'makeup', person: ada },
      { role: 'makeup', person: bo },
      { role: 'hair', person: ada },
    ] as const;

    expect(groupByPeople(credits).map(({ roles }) => roles)).toEqual([['makeup'], ['hair']]);
  });

  it('takes the same people in any order as the same, in the order of the first role', () => {
    const credits = [
      { role: 'makeup', person: bo },
      { role: 'makeup', person: ada },
      { role: 'hair', person: ada },
      { role: 'hair', person: bo },
    ] as const;

    expect(groupByPeople(credits)).toEqual([{ roles: ['makeup', 'hair'], people: [bo, ada] }]);
  });

  it('tells people apart by their address, not by the object', () => {
    const credits = [
      { role: 'makeup', person: who('ada') },
      { role: 'hair', person: who('ada') },
    ] as const;

    expect(groupByPeople(credits)).toHaveLength(1);
  });
});
