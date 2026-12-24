import { describe, expect, it } from 'vitest';
import { parseSlug, slugFromName } from '../../src/domain/slug';
import { errorOf, valueOf } from '../support/result';

describe('slugFromName', () => {
  it.each([
    ['Mint Butter', 'mint-butter'],
    ['Agustina Núñez', 'agustina-nunez'],
    ['Sofía Güemes', 'sofia-guemes'],
    ['  Lilac, front!  ', 'lilac-front'],
    ['Hair & Makeup -- 2', 'hair-makeup-2'],
    ['ÁÉÍÓÚ ñ', 'aeiou-n'],
  ])('turns %j into %j', (name, slug) => {
    expect(valueOf(slugFromName(name))).toBe(slug);
  });

  it.each(['', '   ', '¡¿!?', '---'])('rejects %j, which leaves nothing', (name) => {
    expect(errorOf(slugFromName(name))).toContain('no letters or numbers');
  });
});

describe('parseSlug', () => {
  it('accepts a stored slug', () => {
    expect(valueOf(parseSlug('agustina-nunez'))).toBe('agustina-nunez');
  });

  it.each(['', 'Mint', 'a b', '-a', 'a--b', '../a'])('rejects %j', (input) => {
    expect(errorOf(parseSlug(input))).toContain('slug');
  });
});
