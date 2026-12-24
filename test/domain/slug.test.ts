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

  it.each([
    ['Søren Ødegaard', 'soren-odegaard'],
    ['Łukasz Đorđević', 'lukasz-dordevic'],
    ['Straße ẞ', 'strasse-ss'],
    ['Æbleskiver & Œuvre', 'aebleskiver-oeuvre'],
    ['one^two`three', 'one-two-three'],
  ])('spells %j as %j', (name, slug) => {
    expect(valueOf(slugFromName(name))).toBe(slug);
  });

  it('stops at 80 characters', () => {
    expect(valueOf(slugFromName('a'.repeat(100)))).toBe('a'.repeat(80));
  });

  it('does not end on a hyphen after cutting', () => {
    expect(valueOf(slugFromName(`${'a'.repeat(79)} b`))).toBe('a'.repeat(79));
  });

  it.each(['', '   ', '¡¿!?', '---'])('rejects %j, which leaves nothing', (name) => {
    expect(errorOf(slugFromName(name))).toContain('no letters or numbers');
  });
});

describe('parseSlug', () => {
  it('accepts a stored slug', () => {
    expect(valueOf(parseSlug('agustina-nunez'))).toBe('agustina-nunez');
  });

  it('rejects more than 80 characters', () => {
    expect(parseSlug('a'.repeat(80)).ok).toBe(true);
    expect(errorOf(parseSlug('a'.repeat(81)))).toContain('slug');
  });

  it.each(['', 'Mint', 'a b', '-a', 'a--b', '../a'])('rejects %j', (input) => {
    expect(errorOf(parseSlug(input))).toContain('slug');
  });
});
