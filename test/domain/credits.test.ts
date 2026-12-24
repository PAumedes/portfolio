import { describe, expect, it } from 'vitest';
import { groupByRole, parseRole, ROLES } from '../../src/domain/credits';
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
