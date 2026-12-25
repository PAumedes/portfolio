import { describe, expect, it } from 'vitest';
import { moved } from '../../src/domain/move';

describe('moved', () => {
  it.each([
    ['earlier', 'b', -1, ['b', 'a', 'c']],
    ['later', 'b', 1, ['a', 'c', 'b']],
    ['past the start', 'a', -1, ['a', 'b', 'c']],
    ['past the end', 'c', 1, ['a', 'b', 'c']],
    ['when it is not there', 'z', 1, ['a', 'b', 'c']],
  ] as const)('moves an item %s', (_name, item, by, expected) => {
    expect(moved(['a', 'b', 'c'], item, by)).toEqual(expected);
  });
});
