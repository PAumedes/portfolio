import { describe, expect, it } from 'vitest';
import { contactOf } from '../../src/domain/contact';

const settings = (email: string, instagram: string) => ({
  about_es: '',
  about_en: '',
  email,
  instagram,
});

describe('contactOf', () => {
  it('has nothing to show while the settings are empty', () => {
    expect(contactOf(settings('', '  '))).toEqual({ email: null, instagram: null });
  });

  it('takes an email address', () => {
    expect(contactOf(settings(' hola@example.com ', '')).email).toBe('hola@example.com');
  });

  it.each(['hola', 'a@b', 'a b@example.com', 'a@example.com?cc=b@example.com', '<a@example.com>'])(
    'omits "%s", which is not a plain address',
    (email) => {
      expect(contactOf(settings(email, '')).email).toBeNull();
    },
  );

  it.each([
    'invented.handle',
    '@invented.handle',
    'https://instagram.com/invented.handle',
    'https://www.instagram.com/invented.handle/',
  ])('reads the handle from "%s"', (instagram) => {
    expect(contactOf(settings('', instagram)).instagram).toEqual({
      handle: 'invented.handle',
      url: 'https://www.instagram.com/invented.handle/',
    });
  });

  it.each(['javascript:alert(1)', 'https://evil.example/invented', 'two words', 'a/b'])(
    'omits "%s", which is not an Instagram handle',
    (instagram) => {
      expect(contactOf(settings('', instagram)).instagram).toBeNull();
    },
  );
});
