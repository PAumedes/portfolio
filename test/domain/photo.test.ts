import { describe, expect, it } from 'vitest';
import { createPhoto } from '../../src/domain/photo';
import { photoInput } from '../support/builders';
import { errorOf, valueOf } from '../support/result';

describe('createPhoto', () => {
  it('starts as plain paper on the wall, with no tile title or colours of its own', () => {
    expect(valueOf(createPhoto(photoInput()))).toMatchObject({
      startsDeveloped: false,
      title: null,
      paper: null,
      ink: null,
      focus: { x: 50, y: 50 },
      homePosition: null,
    });
  });

  it('trims the alt text', () => {
    const input = photoInput({ alt: { es: '  Retrato ', en: '\nPortrait\t' } });

    expect(valueOf(createPhoto(input)).alt).toEqual({ es: 'Retrato', en: 'Portrait' });
  });

  it('accepts alt text that is still empty', () => {
    expect(createPhoto(photoInput({ alt: { es: '', en: '' } })).ok).toBe(true);
  });

  it.each([
    ['an empty storage key', { storageKey: '' }, 'storage key'],
    ['a zero width', { width: 0 }, 'size'],
    ['a fractional height', { height: 10.5 }, 'size'],
    ['a width too large to store exactly', { width: 1e300 }, 'size'],
    ['a height too large to store exactly', { height: 2 ** 53 }, 'size'],
    ['a focus outside the photo', { focus: { x: 101, y: 0 } }, 'focus'],
    ['a negative home position', { homePosition: -1 }, 'home position'],
    ['a fractional home position', { homePosition: 0.5 }, 'home position'],
    ['a tile title in one language only', { title: { es: 'Frente', en: ' ' } }, 'title'],
  ])('rejects %s', (_, overrides, message) => {
    expect(errorOf(createPhoto(photoInput(overrides)))).toContain(message);
  });
});
