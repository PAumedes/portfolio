import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { settingsRepository } from '../../src/data/settings';
import { page, submit, textOf, valuesOf } from '../support/admin-client';
import { freshDatabase } from '../support/database';

const stored = () => settingsRepository(env.DB).read();

beforeEach(async () => {
  await freshDatabase();
});

const fields = {
  about_es: 'Hola.\r\n\r\nOtro párrafo.',
  about_en: 'Hello.',
  email: ' hello@example.com ',
  instagram: '@invented.handle',
};

describe('the texts', () => {
  it('are saved and shown again', async () => {
    const response = await submit('/admin/texts', fields);

    expect([response.status, response.headers.get('Location')]).toEqual([
      303,
      '/admin/texts?saved=texts',
    ]);
    expect(await stored()).toEqual({ ...fields, email: 'hello@example.com' });
    expect(valuesOf(await page('/admin/texts'), 'email')).toEqual(['hello@example.com']);
  });

  it('can all be empty, which hides them', async () => {
    await submit('/admin/texts', fields);
    await submit('/admin/texts', { about_es: '', about_en: '', email: '', instagram: ' ' });

    expect(await stored()).toEqual({ about_es: '', about_en: '', email: '', instagram: '' });
  });

  it.each([
    [{ email: 'hello at example.com' }, 'name@example.com'],
    [{ email: 'a@example.com?subject=x' }, 'name@example.com'],
    [{ instagram: 'https://example.com/someone' }, 'handle'],
    [{ instagram: 'javascript:alert(1)' }, 'handle'],
  ])('are refused with %o, keeping what was typed', async (change, message) => {
    const typed = { ...fields, ...change };

    const response = await submit('/admin/texts', typed);
    const body = await response.text();

    expect(response.status).toBe(422);
    expect(textOf(body)).toContain(message);
    expect(valuesOf(body, 'email')).toEqual([typed.email]);
    expect(valuesOf(body, 'instagram')).toEqual([typed.instagram]);
    expect(valuesOf(body, 'about_en')).toEqual(['Hello.']);
    expect((await stored()).about_en).toBe('');
  });

  it('escapes what was typed', async () => {
    const hostile = '</textarea><script>alert(1)</script>';
    await submit('/admin/texts', { ...fields, about_es: hostile });

    expect(await page('/admin/texts')).not.toContain('<script>alert');
  });
});
