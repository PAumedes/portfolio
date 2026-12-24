import { describe, expect, it } from 'vitest';
import { createPerson } from '../../src/domain/person';
import { errorOf, valueOf } from '../support/result';

describe('createPerson', () => {
  it('trims the name and makes a slug from it', () => {
    expect(valueOf(createPerson({ name: ' Inventada Peña ' }))).toEqual({
      name: 'Inventada Peña',
      slug: 'inventada-pena',
      url: null,
    });
  });

  it('keeps a given slug', () => {
    expect(valueOf(createPerson({ name: 'New Name', slug: 'old-name' })).slug).toBe('old-name');
  });

  it('accepts a web address and treats a blank one as none', () => {
    const url = 'https://example.com/ana';

    expect(valueOf(createPerson({ name: 'Ana', url })).url).toBe(url);
    expect(valueOf(createPerson({ name: 'Ana', url: ' ' })).url).toBeNull();
  });

  it.each([
    'javascript:alert(1)',
    'javascript:alert(1)//http://x',
    'data:text/html,x',
    'example.com',
    'https://',
    'http:// x',
    'https://example.com/a b',
    'https://example.com/\n<script>',
  ])('rejects %j as a web address, because it becomes a link', (url) => {
    expect(errorOf(createPerson({ name: 'Ana', url }))).toContain('http');
  });

  it('rejects a blank name even when the slug is given', () => {
    expect(errorOf(createPerson({ name: '  ', slug: 'ana' }))).toContain('name');
  });

  it('rejects a name with nothing to make a slug from', () => {
    expect(createPerson({ name: ' ' }).ok).toBe(false);
  });
});
